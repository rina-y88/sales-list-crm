-- 通話履歴：代表ヒットフラグ
alter table public.call_logs
  add column if not exists rep_hit boolean not null default false;

create index if not exists call_logs_rep_hit_idx
  on public.call_logs (rep_hit)
  where rep_hit = true;
