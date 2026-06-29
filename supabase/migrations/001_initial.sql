-- ============================================================
-- 営業リスト管理 MVP — 初期マイグレーション
-- ============================================================

-- -------------------- leads --------------------
create table if not exists public.leads (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  company_name       text        not null,
  representative_name text,
  position           text,
  phone              text,
  email              text,
  website            text,
  prefecture         text,
  address            text,
  industry           text,
  status             text        not null default '未対応',
  recall_date        date,
  recall_time        time,
  list_name          text,
  assigned_to        text,
  notes              text
);

-- 検索で頻繁に使うカラムにインデックスを付与
create index if not exists leads_company_name_idx  on public.leads using gin (to_tsvector('simple', company_name));
create index if not exists leads_phone_idx          on public.leads (phone);
create index if not exists leads_prefecture_idx     on public.leads (prefecture);
create index if not exists leads_status_idx         on public.leads (status);
create index if not exists leads_updated_at_idx     on public.leads (updated_at desc);
create index if not exists leads_recall_date_idx    on public.leads (recall_date);

-- updated_at を自動更新するトリガー
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 同じファイルを SQL Editor で再実行してもエラーにならないようにする
drop trigger if exists leads_set_updated_at on public.leads;

create trigger leads_set_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- -------------------- call_logs --------------------
create table if not exists public.call_logs (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  lead_id          uuid        not null references public.leads(id) on delete cascade,
  occurred_at      timestamptz not null default now(),
  start_time       time,
  end_time         time,
  staff_name       text,
  result           text,
  category         text,
  memo             text,
  duration_minutes numeric(5,1)
);

-- lead_id での絞り込みが最頻出なのでインデックスを付与
create index if not exists call_logs_lead_id_idx    on public.call_logs (lead_id);
create index if not exists call_logs_occurred_at_idx on public.call_logs (occurred_at desc);

-- -------------------- RLS --------------------
-- MVP: authenticated ユーザー全員が同一テナントとして全データを共有
-- （将来のマルチテナント化では leads/call_logs に tenant_id を追加して policy を差し替える）

alter table public.leads     enable row level security;
alter table public.call_logs enable row level security;

-- 再実行時に policy 名の重複を避ける
drop policy if exists "authenticated users can select leads" on public.leads;
drop policy if exists "authenticated users can insert leads" on public.leads;
drop policy if exists "authenticated users can update leads" on public.leads;
drop policy if exists "authenticated users can delete leads" on public.leads;
drop policy if exists "authenticated users can select call_logs" on public.call_logs;
drop policy if exists "authenticated users can insert call_logs" on public.call_logs;
drop policy if exists "authenticated users can update call_logs" on public.call_logs;
drop policy if exists "authenticated users can delete call_logs" on public.call_logs;

-- leads
create policy "authenticated users can select leads"
  on public.leads for select
  to authenticated using (true);

create policy "authenticated users can insert leads"
  on public.leads for insert
  to authenticated with check (true);

create policy "authenticated users can update leads"
  on public.leads for update
  to authenticated using (true) with check (true);

create policy "authenticated users can delete leads"
  on public.leads for delete
  to authenticated using (true);

-- call_logs
create policy "authenticated users can select call_logs"
  on public.call_logs for select
  to authenticated using (true);

create policy "authenticated users can insert call_logs"
  on public.call_logs for insert
  to authenticated with check (true);

create policy "authenticated users can update call_logs"
  on public.call_logs for update
  to authenticated using (true) with check (true);

create policy "authenticated users can delete call_logs"
  on public.call_logs for delete
  to authenticated using (true);
