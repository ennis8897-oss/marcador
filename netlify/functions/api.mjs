import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};

const reply = (status, data) =>
  new Response(JSON.stringify(data), { status, headers });

const db = () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en Netlify.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
};

function getPath(request) {
  const requestUrl = new URL(request.url);
  const action = requestUrl.searchParams.get("action");
  if (action) return action.replace(/^\/+|\/+$/g, "");
  const pathname = requestUrl.pathname;
  // Funciona tanto con la ruta pública reescrita /api/... como con la ruta
  // interna /.netlify/functions/api/...
  const apiIndex = pathname.lastIndexOf("/api/");
  if (apiIndex >= 0) return pathname.slice(apiIndex + 5).replace(/^\/+|\/+$/g, "");
  const functionPrefix = "/.netlify/functions/api";
  if (pathname.startsWith(functionPrefix)) {
    return pathname.slice(functionPrefix.length).replace(/^\/+|\/+$/g, "");
  }
  return pathname.replace(/^\/+|\/+$/g, "");
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function getRole(request) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    return jwt.verify(token, process.env.JWT_SECRET).role;
  } catch {
    return "";
  }
}

const safe = row => {
  if (!row) return row;
  const { moderator_code_hash, ...out } = row;
  return out;
};

async function state() {
  const { data, error } = await db()
    .from("match_state").select("*").eq("id", true).single();
  if (error) throw error;
  return data;
}

const periods = ["PREVIA", "1.er TIEMPO", "ENTRETIEMPO", "2.º TIEMPO", "TIEMPO EXTRA", "PENALES", "FINALIZADO"];
const teams = ["home", "away"];
const eventTypes = ["GOL", "AMARILLA", "ROJA", "CAMBIO"];

function cleanEvent(x) {
  const type = String(x.type || "").toUpperCase();
  const team = String(x.team || "");
  if (!eventTypes.includes(type) || !teams.includes(team)) throw new Error("Evento inválido.");
  return {
    id: randomUUID(),
    type,
    team,
    player: String(x.player || "").slice(0, 50),
    detail: String(x.detail || "").slice(0, 80),
    at: new Date().toISOString()
  };
}

export default async function handler(request) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

  try {
    const path = getPath(request);
    const method = request.method.toUpperCase();

    if (method === "GET" && path === "state") {
      return reply(200, safe(await state()));
    }
    if (method !== "POST") {
      return reply(405, { error: "Método no permitido." });
    }

    const body = await readBody(request);
    const client = db();
    const currentRole = getRole(request);

    if (path === "login-admin" || path === "login-moderator") {
      if (!process.env.JWT_SECRET) {
        return reply(500, { error: "Falta configurar JWT_SECRET en Netlify." });
      }
      const row = await state();
      const ok = path === "login-admin"
        ? !!process.env.ADMIN_PASSWORD_HASH &&
          await bcrypt.compare(String(body.password || ""), process.env.ADMIN_PASSWORD_HASH)
        : !!row.moderator_code_hash &&
          await bcrypt.compare(String(body.code || ""), row.moderator_code_hash);

      if (!ok) return reply(401, { error: "Clave incorrecta." });

      const token = jwt.sign(
        { role: path === "login-admin" ? "admin" : "moderator" },
        process.env.JWT_SECRET,
        { expiresIn: "12h" }
      );
      return reply(200, { token });
    }

    if (path === "moderator-code") {
      if (currentRole !== "admin") return reply(401, { error: "Iniciá sesión como streamer." });
      const code = String(body.code || "");
      if (!/^[0-9]{6,12}$/.test(code)) {
        return reply(400, { error: "Usá entre 6 y 12 números." });
      }
      const hash = await bcrypt.hash(code, 12);
      const { error } = await client.from("match_state")
        .update({ moderator_code_hash: hash, updated_at: new Date().toISOString() })
        .eq("id", true);
      if (error) throw error;
      return reply(200, { ok: true });
    }

    if (path === "update") {
      if (currentRole !== "admin") return reply(401, { error: "Sesión del streamer inválida." });

      const allowed = [
        "home_name", "away_name", "home_badge", "away_badge",
        "home_color", "away_color", "period", "elapsed_seconds",
        "running", "started_at", "home_score", "away_score",
        "home_yellow", "away_yellow", "home_red", "away_red"
      ];
      const update = {};
      for (const key of allowed) {
        if (Object.hasOwn(body, key)) update[key] = body[key];
      }

      if ("period" in update && !periods.includes(update.period)) {
        return reply(400, { error: "Período inválido." });
      }
      for (const key of ["home_name", "away_name", "home_badge", "away_badge"]) {
        if (key in update) update[key] = String(update[key]).trim().slice(0, 40);
      }
      for (const key of ["home_score", "away_score", "home_yellow", "away_yellow", "home_red", "away_red", "elapsed_seconds"]) {
        if (key in update) {
          update[key] = Number(update[key]);
          if (!Number.isInteger(update[key]) || update[key] < 0 || update[key] > 1000000) {
            return reply(400, { error: "Número inválido." });
          }
        }
      }
      for (const key of ["home_color", "away_color"]) {
        if (key in update && !/^#[0-9a-fA-F]{6}$/.test(update[key])) {
          return reply(400, { error: "Color inválido." });
        }
      }
      if ("running" in update && typeof update.running !== "boolean") {
        return reply(400, { error: "Estado del reloj inválido." });
      }
      if (update.running === true && !("started_at" in update)) {
        update.started_at = new Date().toISOString();
      }
      if (update.running === false) update.started_at = null;

      update.updated_at = new Date().toISOString();
      const { data, error } = await client.from("match_state")
        .update(update).eq("id", true).select("*").single();
      if (error) throw error;
      return reply(200, safe(data));
    }

    if (path === "event") {
      if (!["admin", "moderator"].includes(currentRole)) {
        return reply(401, { error: "Iniciá sesión." });
      }
      const row = await state();
      const item = cleanEvent(body);
      const events = [item, ...(Array.isArray(row.events) ? row.events : [])].slice(0, 100);
      const update = { events, updated_at: new Date().toISOString() };
      const prefix = item.team;
      if (item.type === "GOL") update[`${prefix}_score`] = row[`${prefix}_score`] + 1;
      if (item.type === "AMARILLA") update[`${prefix}_yellow`] = row[`${prefix}_yellow`] + 1;
      if (item.type === "ROJA") update[`${prefix}_red`] = row[`${prefix}_red`] + 1;

      const { data, error } = await client.from("match_state")
        .update(update).eq("id", true).select("*").single();
      if (error) throw error;
      return reply(200, safe(data));
    }

    if (path === "undo-event") {
      if (!["admin", "moderator"].includes(currentRole)) {
        return reply(401, { error: "Iniciá sesión." });
      }
      const row = await state();
      const events = Array.isArray(row.events) ? [...row.events] : [];
      const last = events.shift();
      if (!last) return reply(400, { error: "No hay eventos para deshacer." });

      const update = { events, updated_at: new Date().toISOString() };
      const key = last.team;
      if (last.type === "GOL") update[`${key}_score`] = Math.max(0, row[`${key}_score`] - 1);
      if (last.type === "AMARILLA") update[`${key}_yellow`] = Math.max(0, row[`${key}_yellow`] - 1);
      if (last.type === "ROJA") update[`${key}_red`] = Math.max(0, row[`${key}_red`] - 1);

      const { data, error } = await client.from("match_state")
        .update(update).eq("id", true).select("*").single();
      if (error) throw error;
      return reply(200, safe(data));
    }

    return reply(404, { error: "Ruta inexistente." });
  } catch (error) {
    console.error("MARCADOR LIVE API ERROR:", error);
    return reply(500, { error: error?.message || "Error interno. Revisá Supabase y Netlify." });
  }
}
