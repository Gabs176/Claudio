create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 120),
  crisis_type text not null check (crisis_type in ('terremoto','inundacion','apagon','emergencia')),
  city text not null check (char_length(city) <= 80),
  intensity numeric not null check (intensity between 1 and 10),
  params jsonb not null default '{}'::jsonb check (pg_column_size(params) < 20000),
  decisions jsonb not null default '[]'::jsonb check (pg_column_size(decisions) < 20000),
  results jsonb not null default '{}'::jsonb check (pg_column_size(results) < 100000)
);
create index simulations_created_at_idx on public.simulations (created_at desc);
alter table public.simulations enable row level security;
create policy "Lectura pública de simulaciones" on public.simulations for select to anon, authenticated using (true);
create policy "Inserción pública de simulaciones" on public.simulations for insert to anon, authenticated with check (true);
