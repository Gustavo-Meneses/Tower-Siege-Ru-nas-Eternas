-- Execute este script no SQL Editor do seu projeto gratuito no Supabase
-- para ativar o Ranking Global do Tower Siege: Ruínas Eternas v3.0

create table if not exists public.tower_siege_scores (
  id bigint generated always as identity primary key,
  player_name text not null check (char_length(player_name) between 1 and 24),
  score integer not null check (score >= 0 and score <= 5000000),
  wave integer not null check (wave >= 0 and wave <= 15),
  biome text not null default 'ruins',
  kills integer not null default 0 check (kills >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_tower_siege_scores_desc
  on public.tower_siege_scores (score desc);

-- Habilita Row Level Security (RLS) com leitura e envio público validado
alter table public.tower_siege_scores enable row level security;

create policy "Leitura publica do ranking"
  on public.tower_siege_scores
  for select
  using (true);

create policy "Envio publico de pontuacao"
  on public.tower_siege_scores
  for insert
  with check (score >= 0 and wave >= 0 and wave <= 15);
