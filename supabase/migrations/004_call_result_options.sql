-- ============================================================
-- 通話結果選択肢マスタ
-- ============================================================
create table if not exists public.call_result_options (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  sort_order int  not null default 0,
  created_at timestamptz not null default now()
);

alter table public.call_result_options enable row level security;

-- 再実行・英語／日本語のポリシー名の両方に対応（既存ポリシーをすべて外してから作り直す）
do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public'
      and tablename = 'call_result_options'
  loop
    execute format(
      'drop policy if exists %I on public.call_result_options',
      pol.policyname
    );
  end loop;
end;
$$;

create policy "authenticated users can select call_result_options"
  on public.call_result_options for select to authenticated using (true);
create policy "authenticated users can insert call_result_options"
  on public.call_result_options for insert to authenticated with check (true);
create policy "authenticated users can update call_result_options"
  on public.call_result_options for update to authenticated using (true) with check (true);
create policy "authenticated users can delete call_result_options"
  on public.call_result_options for delete to authenticated using (true);

-- 初期データ（既存の選択肢をそのまま登録）
insert into public.call_result_options (label, sort_order) values
  ('折TELあり', 1),
  ('アポOK',    2),
  ('訪問済',    3),
  ('受注',      4),
  ('失注',      5),
  ('NG',        6),
  ('不在',      7),
  ('担当不在',  8),
  ('留守電',    9),
  ('番号不明',  10),
  ('その他',    11)
on conflict do nothing;
