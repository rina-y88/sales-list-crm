-- Phase 1+2: リード項目拡張 + アウトリーチ履歴（メール・フォーム）

-- -------------------- leads 拡張 --------------------
alter table public.leads
  add column if not exists contact_form_url text,
  add column if not exists google_maps_url text,
  add column if not exists instagram_url text,
  add column if not exists primary_channel text,
  add column if not exists next_action_date date,
  add column if not exists next_action_note text;

create index if not exists leads_next_action_date_idx
  on public.leads (next_action_date)
  where next_action_date is not null;

-- -------------------- outreach_logs --------------------
create table if not exists public.outreach_logs (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  lead_id         uuid not null references public.leads(id) on delete cascade,
  channel         text not null check (channel in ('email', 'form', 'dm')),
  sent_at         timestamptz not null default now(),
  staff_name      text,
  subject         text,
  body            text,
  reply_received  boolean not null default false,
  reply_content   text,
  result          text,
  memo            text
);

create index if not exists outreach_logs_lead_id_idx
  on public.outreach_logs (lead_id);
create index if not exists outreach_logs_sent_at_idx
  on public.outreach_logs (sent_at desc);
create index if not exists outreach_logs_channel_idx
  on public.outreach_logs (channel);

alter table public.outreach_logs enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'outreach_logs'
  loop
    execute format('drop policy if exists %I on public.outreach_logs', pol.policyname);
  end loop;
end;
$$;

create policy "auth select outreach_logs"
  on public.outreach_logs for select to authenticated using (true);
create policy "auth insert outreach_logs"
  on public.outreach_logs for insert to authenticated with check (true);
create policy "auth update outreach_logs"
  on public.outreach_logs for update to authenticated using (true) with check (true);
create policy "auth delete outreach_logs"
  on public.outreach_logs for delete to authenticated using (true);

-- -------------------- ステータス拡張 --------------------
insert into public.lead_status_options (label, sort_order) values
  ('架電済み',        10),
  ('不在',            11),
  ('担当者不在',      12),
  ('資料送付',        13),
  ('フォーム送信済み', 14),
  ('メール送信済み',   15),
  ('DM送信済み',      16),
  ('返信あり',        17),
  ('興味あり',        18),
  ('追客中',          19),
  ('商談化',          20),
  ('受注',            21)
on conflict (label) do nothing;
