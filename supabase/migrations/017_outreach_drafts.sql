-- フェーズ2：AIによる営業文面の下書き
create table if not exists public.outreach_drafts (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  lead_id       uuid not null references public.leads(id) on delete cascade,
  step          int  not null check (step between 1 and 3),
  entry         text not null check (entry in ('pisca', 'miseshirube')),
  channel       text not null check (channel in ('email', 'form')),
  subject       text,
  body          text,
  observations  jsonb not null default '[]',
  status        text not null default 'draft' check (status in ('draft', 'approved', 'discarded')),
  model         text,
  error         text
);

create index if not exists outreach_drafts_lead_id_idx    on public.outreach_drafts (lead_id);
create index if not exists outreach_drafts_status_idx     on public.outreach_drafts (status);
create index if not exists outreach_drafts_created_at_idx on public.outreach_drafts (created_at desc);

drop trigger if exists outreach_drafts_set_updated_at on public.outreach_drafts;
create trigger outreach_drafts_set_updated_at
  before update on public.outreach_drafts
  for each row execute function public.set_updated_at();

alter table public.outreach_drafts enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'outreach_drafts'
  loop
    execute format('drop policy if exists %I on public.outreach_drafts', pol.policyname);
  end loop;
end;
$$;

create policy "auth select outreach_drafts"
  on public.outreach_drafts for select to authenticated using (true);
create policy "auth insert outreach_drafts"
  on public.outreach_drafts for insert to authenticated with check (true);
create policy "auth update outreach_drafts"
  on public.outreach_drafts for update to authenticated using (true) with check (true);
create policy "auth delete outreach_drafts"
  on public.outreach_drafts for delete to authenticated using (true);

-- 送信記録と下書きのひもづけ
alter table public.outreach_logs
  add column if not exists draft_id uuid references public.outreach_drafts(id) on delete set null;

create index if not exists outreach_logs_draft_id_idx
  on public.outreach_logs (draft_id)
  where draft_id is not null;
