-- Ejecutá todo este archivo en Supabase > SQL Editor > New query.
create table if not exists public.match_state (
  id boolean primary key default true check (id = true),
  home_name text not null default 'LOCAL',
  away_name text not null default 'VISITANTE',
  home_badge text not null default 'L',
  away_badge text not null default 'V',
  home_color text not null default '#9b5cff',
  away_color text not null default '#26d9cf',
  home_score integer not null default 0 check (home_score >= 0),
  away_score integer not null default 0 check (away_score >= 0),
  home_yellow integer not null default 0,
  away_yellow integer not null default 0,
  home_red integer not null default 0,
  away_red integer not null default 0,
  period text not null default 'PREVIA',
  elapsed_seconds integer not null default 0,
  running boolean not null default false,
  started_at timestamptz,
  events jsonb not null default '[]'::jsonb,
  moderator_code_hash text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.match_state add column if not exists home_yellow integer not null default 0;
alter table public.match_state add column if not exists away_yellow integer not null default 0;
alter table public.match_state add column if not exists home_red integer not null default 0;
alter table public.match_state add column if not exists away_red integer not null default 0;
alter table public.match_state add column if not exists events jsonb not null default '[]'::jsonb;
insert into public.match_state (id) values (true) on conflict (id) do nothing;
alter table public.match_state enable row level security;
revoke all on public.match_state from anon, authenticated;

-- Importante: el acceso a la tabla se realiza únicamente desde la función segura de Netlify.
