-- ============================================================
-- ステータス選択肢マスタ
-- ============================================================
create table if not exists public.lead_status_options (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  sort_order int  not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists lead_status_options_label_idx
  on public.lead_status_options (label);

alter table public.lead_status_options enable row level security;

-- 再実行時に policy 名の重複を避ける
do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public'
      and tablename = 'lead_status_options'
  loop
    execute format(
      'drop policy if exists %I on public.lead_status_options',
      pol.policyname
    );
  end loop;
end;
$$;

create policy "auth select lead_status_options"
  on public.lead_status_options for select to authenticated using (true);
create policy "auth insert lead_status_options"
  on public.lead_status_options for insert to authenticated with check (true);
create policy "auth update lead_status_options"
  on public.lead_status_options for update to authenticated using (true) with check (true);
create policy "auth delete lead_status_options"
  on public.lead_status_options for delete to authenticated using (true);

insert into public.lead_status_options (label, sort_order) values
  ('未対応',      1),
  ('アプローチ中',2),
  ('保留',        3),
  ('商談中',      4),
  ('成約',        5),
  ('失注',        6),
  ('代表NG',      7),
  ('対象外',      8)
on conflict (label) do nothing;
