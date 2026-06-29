-- テレアポ日次データ
create table if not exists public.call_daily_stats (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  date            date        not null,
  staff_name      text        not null,
  calls           int         not null default 0, -- コール数
  conversations   int         not null default 0, -- 対話数
  hits            int         not null default 0, -- HIT数
  closings        int         not null default 0, -- CL数
  appointments    int         not null default 0, -- アポ数
  adoptions       int         not null default 0, -- 採用数
  completed_lists int,                            -- 完了リスト数（任意）
  unique(date, staff_name)
);

create index if not exists call_daily_stats_date_idx       on public.call_daily_stats (date desc);
create index if not exists call_daily_stats_staff_idx      on public.call_daily_stats (staff_name);

create trigger call_daily_stats_set_updated_at
  before update on public.call_daily_stats
  for each row execute function public.set_updated_at();

alter table public.call_daily_stats enable row level security;
create policy "auth select call_daily_stats" on public.call_daily_stats for select to authenticated using (true);
create policy "auth insert call_daily_stats" on public.call_daily_stats for insert to authenticated with check (true);
create policy "auth update call_daily_stats" on public.call_daily_stats for update to authenticated using (true) with check (true);
create policy "auth delete call_daily_stats" on public.call_daily_stats for delete to authenticated using (true);
