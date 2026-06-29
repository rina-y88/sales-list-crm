-- ============================================================
-- CSV インポート履歴ログ
-- ============================================================
create table if not exists public.import_logs (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  source_type      text not null check (source_type in ('standard', 'octoparse')),
  file_name        text,
  total_raw        int not null default 0,
  csv_dupes        int not null default 0,
  processed        int not null default 0,
  inserted         int not null default 0,
  db_dupes         int not null default 0,
  rank_a           int not null default 0,
  rank_b           int not null default 0,
  rank_c           int not null default 0,
  rank_a_inserted  int not null default 0,
  rank_b_inserted  int not null default 0,
  rank_c_inserted  int not null default 0,
  site_fetched     int not null default 0,
  list_names       text[] not null default '{}',
  imported_by      text
);

create index if not exists import_logs_created_at_idx
  on public.import_logs (created_at desc);

alter table public.import_logs enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'import_logs'
  loop
    execute format('drop policy if exists %I on public.import_logs', pol.policyname);
  end loop;
end;
$$;

create policy "authenticated users can select import_logs"
  on public.import_logs for select to authenticated using (true);
create policy "authenticated users can insert import_logs"
  on public.import_logs for insert to authenticated with check (true);
