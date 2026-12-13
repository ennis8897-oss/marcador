import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

const db = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const headers = {
  "Content-Type":"application/json", "Cache-Control":"no-store",
  "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Content-Type, Authorization",
  "Access-Control-Allow-Methods":"GET, POST, OPTIONS"
};
const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
const bodyOf = e => { try { return JSON.parse(e.body || "{}"); } catch { return {}; } };
const bearer = e => {
  const h = e.headers.authorization || e.headers.Authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
};
function role(e) {
  try { return jwt.verify(bearer(e), process.env.JWT_SECRET).role; } catch { return ""; }
}
const safe = row => { const { moderator_code_hash, ...out } = row; return out; };
async function state() {
  const { data, error } = await db().from("match_state").select("*").eq("id", true).single();
  if (error) throw error;
  return data;
}
const periods = ["PREVIA","1.er TIEMPO","ENTRETIEMPO","2.º TIEMPO","TIEMPO EXTRA","PENALES","FINALIZADO"];
const teams = ["home","away"];
const eventTypes = ["GOL","AMARILLA","ROJA","CAMBIO"];
function cleanEvent(x) {
  const type = String(x.type || "").toUpperCase();
  const team = String(x.team || "");
  if (!eventTypes.includes(type) || !teams.includes(team)) throw new Error("Evento inválido.");
  return { id: randomUUID(), type, team, player: String(x.player || "").slice(0,50), detail: String(x.detail || "").slice(0,80), at: new Date().toISOString() };
}
export default async event => {
  if (event.httpMethod === "OPTIONS") return { statusCode:204, headers };
  try {
    const path = event.path.split("/api/").pop();
    if (event.httpMethod === "GET" && path === "state") return reply(200, safe(await state()));
    if (event.httpMethod !== "POST") return reply(405,{error:"Método no permitido"});
    const body = bodyOf(event), client = db(), currentRole = role(event);

    if (path === "login-admin" || path === "login-moderator") {
      if (!process.env.JWT_SECRET) return reply(500,{error:"Falta configurar JWT_SECRET en Netlify."});
      const row = await state();
      const ok = path === "login-admin"
        ? process.env.ADMIN_PASSWORD_HASH && await bcrypt.compare(String(body.password || ""), process.env.ADMIN_PASSWORD_HASH)
        : row.moderator_code_hash && await bcrypt.compare(String(body.code || ""), row.moderator_code_hash);
      if (!ok) return reply(401,{error:"Clave incorrecta."});
      return reply(200,{token:jwt.sign({role:path === "login-admin" ? "admin" : "moderator"},process.env.JWT_SECRET,{expiresIn:"12h"})});
    }
    if (path === "moderator-code") {
      if (currentRole !== "admin") return reply(401,{error:"Iniciá sesión como streamer."});
      const code = String(body.code || "");
      if (!/^[0-9]{6,12}$/.test(code)) return reply(400,{error:"Usá entre 6 y 12 números."});
      const hash = await bcrypt.hash(code,12);
      const {error} = await client.from("match_state").update({moderator_code_hash:hash,updated_at:new Date().toISOString()}).eq("id",true);
      if (error) throw error;
      return reply(200,{ok:true});
    }
    if (path === "update") {
      if (currentRole !== "admin") return reply(401,{error:"Sesión del streamer inválida."});
      const allowed = ["home_name","away_name","home_badge","away_badge","home_color","away_color","period","elapsed_seconds","running","started_at","home_score","away_score","home_yellow","away_yellow","home_red","away_red"];
      const update = {};
      for (const k of allowed) if (Object.hasOwn(body,k)) update[k] = body[k];
      if ("period" in update && !periods.includes(update.period)) return reply(400,{error:"Período inválido."});
      for (const k of ["home_name","away_name","home_badge","away_badge"]) if (k in update) update[k] = String(update[k]).trim().slice(0,40);
      for (const k of ["home_score","away_score","home_yellow","away_yellow","home_red","away_red","elapsed_seconds"]) {
        if (k in update) { update[k] = Number(update[k]); if (!Number.isInteger(update[k]) || update[k] < 0 || update[k] > 1000000) return reply(400,{error:"Número inválido."}); }
      }
      for (const k of ["home_color","away_color"]) if (k in update && !/^#[0-9a-fA-F]{6}$/.test(update[k])) return reply(400,{error:"Color inválido."});
      if ("running" in update && typeof update.running !== "boolean") return reply(400,{error:"Estado del reloj inválido."});
      if (update.running === true && !("started_at" in update)) update.started_at = new Date().toISOString();
      if (update.running === false) update.started_at = null;
      update.updated_at = new Date().toISOString();
      const {data,error} = await client.from("match_state").update(update).eq("id",true).select("*").single();
      if (error) throw error;
      return reply(200,safe(data));
    }
    if (path === "event") {
      if (!["admin","moderator"].includes(currentRole)) return reply(401,{error:"Iniciá sesión."});
      const row = await state();
      const item = cleanEvent(body);
      const events = [item, ...(Array.isArray(row.events) ? row.events : [])].slice(0,100);
      const update = { events, updated_at:new Date().toISOString() };
      const prefix = item.team;
      if (item.type === "GOL") update[`${prefix}_score`] = row[`${prefix}_score`] + 1;
      if (item.type === "AMARILLA") update[`${prefix}_yellow`] = row[`${prefix}_yellow`] + 1;
      if (item.type === "ROJA") update[`${prefix}_red`] = row[`${prefix}_red`] + 1;
      const {data,error} = await client.from("match_state").update(update).eq("id",true).select("*").single();
      if (error) throw error;
      return reply(200,safe(data));
    }
    if (path === "undo-event") {
      if (!["admin","moderator"].includes(currentRole)) return reply(401,{error:"Iniciá sesión."});
      const row = await state(), events = Array.isArray(row.events) ? [...row.events] : [];
      const last = events.shift();
      if (!last) return reply(400,{error:"No hay eventos para deshacer."});
      const update = {events,updated_at:new Date().toISOString()};
      const key = last.team;
      if (last.type === "GOL") update[`${key}_score`] = Math.max(0,row[`${key}_score`]-1);
      if (last.type === "AMARILLA") update[`${key}_yellow`] = Math.max(0,row[`${key}_yellow`]-1);
      if (last.type === "ROJA") update[`${key}_red`] = Math.max(0,row[`${key}_red`]-1);
      const {data,error} = await client.from("match_state").update(update).eq("id",true).select("*").single();
      if (error) throw error;
      return reply(200,safe(data));
    }
    return reply(404,{error:"Ruta inexistente."});
  } catch (e) {
    console.error(e);
    return reply(500,{error:e.message || "Error interno. Revisá Supabase y Netlify."});
  }
};