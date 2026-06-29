-- ============================================================
-- 商談記録・契約管理
-- ============================================================

-- 商談記録（商談ごとのセッション）
create table if not exists public.negotiation_logs (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  lead_id         uuid not null references public.leads(id) on delete cascade,
  occurred_at     date not null default current_date,
  staff_name      text,
  content         text,          -- 商談内容
  next_action     text,          -- 次のアクション
  next_date       date,          -- 次回日程
  proposed_amount numeric(12,0), -- 提案金額
  drive_url       text,          -- Google Drive URL（録音・動画）
  memo            text
);

create index if not exists negotiation_logs_lead_id_idx on public.negotiation_logs (lead_id);
create index if not exists negotiation_logs_occurred_at_idx on public.negotiation_logs (occurred_at desc);

alter table public.negotiation_logs enable row level security;
create policy "auth select negotiation_logs"  on public.negotiation_logs for select    to authenticated using (true);
create policy "auth insert negotiation_logs"  on public.negotiation_logs for insert    to authenticated with check (true);
create policy "auth update negotiation_logs"  on public.negotiation_logs for update    to authenticated using (true) with check (true);
create policy "auth delete negotiation_logs"  on public.negotiation_logs for delete    to authenticated using (true);

-- 契約管理（契約情報 + アフターフォロー）
-- log_type: 'contract'=契約情報, 'followup'=フォロー対応
create table if not exists public.contract_logs (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  lead_id          uuid not null references public.leads(id) on delete cascade,
  log_type         text not null default 'followup', -- 'contract' | 'followup'
  occurred_at      date not null default current_date,
  staff_name       text,
  content          text,           -- 対応内容
  contract_amount  numeric(12,0),  -- 契約金額（log_type='contract' のみ）
  product_name     text,           -- 商品・プラン名
  next_follow_date date,           -- 次回フォロー日
  drive_url        text,           -- Google Drive URL
  memo             text
);

create index if not exists contract_logs_lead_id_idx    on public.contract_logs (lead_id);
create index if not exists contract_logs_occurred_at_idx on public.contract_logs (occurred_at desc);

alter table public.contract_logs enable row level security;
create policy "auth select contract_logs" on public.contract_logs for select    to authenticated using (true);
create policy "auth insert contract_logs" on public.contract_logs for insert    to authenticated with check (true);
create policy "auth update contract_logs" on public.contract_logs for update    to authenticated using (true) with check (true);
create policy "auth delete contract_logs" on public.contract_logs for delete    to authenticated using (true);
