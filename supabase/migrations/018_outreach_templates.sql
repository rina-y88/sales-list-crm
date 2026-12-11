-- ============================================================
-- 営業文面のテンプレート（フォーム・メール）
--   outreach_templates      : テンプレート本体（社内で共有）
--   user_outreach_template  : 各ユーザーがチャネルごとに最後に選んだテンプレート（次回のデフォルト）
-- 差し込み：{{会社名}} {{宛名}} {{会社宛名}} {{代表者名}} {{業種}} {{業種向け}} {{署名}}
-- ============================================================
create table if not exists public.outreach_templates (
  id         uuid primary key default gen_random_uuid(),
  channel    text not null check (channel in ('form', 'email')),
  name       text not null,
  subject    text,
  body       text not null,
  sort_order int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outreach_templates_channel_idx
  on public.outreach_templates (channel, sort_order);

drop trigger if exists outreach_templates_set_updated_at on public.outreach_templates;
create trigger outreach_templates_set_updated_at
  before update on public.outreach_templates
  for each row execute function public.set_updated_at();

alter table public.outreach_templates enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'outreach_templates'
  loop
    execute format('drop policy if exists %I on public.outreach_templates', pol.policyname);
  end loop;
end;
$$;

create policy "auth select outreach_templates"
  on public.outreach_templates for select to authenticated using (true);
create policy "auth insert outreach_templates"
  on public.outreach_templates for insert to authenticated with check (true);
create policy "auth update outreach_templates"
  on public.outreach_templates for update to authenticated using (true) with check (true);
create policy "auth delete outreach_templates"
  on public.outreach_templates for delete to authenticated using (true);

-- 最後に選んだテンプレート（ユーザー×チャネルごと）
create table if not exists public.user_outreach_template (
  user_id     uuid not null references auth.users(id) on delete cascade,
  channel     text not null check (channel in ('form', 'email')),
  template_id uuid references public.outreach_templates(id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, channel)
);

alter table public.user_outreach_template enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'user_outreach_template'
  loop
    execute format('drop policy if exists %I on public.user_outreach_template', pol.policyname);
  end loop;
end;
$$;

create policy "own select user_outreach_template"
  on public.user_outreach_template for select to authenticated using (user_id = auth.uid());
create policy "own insert user_outreach_template"
  on public.user_outreach_template for insert to authenticated with check (user_id = auth.uid());
create policy "own update user_outreach_template"
  on public.user_outreach_template for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 初期データ：これまでの固定文面（そのチャネルのテンプレートが1件もないときだけ登録）
insert into public.outreach_templates (channel, name, subject, body, sort_order)
select 'form', '標準（Web集客の改善提案）', null, $body${{宛名}}

はじめまして。PiscaCreate株式会社の山田です。

貴社（{{会社名}}）のWebサイト・Googleマップを拝見し、
問い合わせ導線や集客面で改善の余地があると感じ、ご連絡いたしました。

・Google口コミ / MEO
・スマホ表示・問い合わせフォーム
・LINE / SNS 導線

15分程度、改善案をご共有できれば幸いです。
ご検討よろしくお願いいたします。

{{署名}}$body$, 1
where not exists (select 1 from public.outreach_templates where channel = 'form');

insert into public.outreach_templates (channel, name, subject, body, sort_order)
select 'email', '標準（Web集客の改善提案）',
  '【ご提案】{{会社名}}様のWeb集客・問い合わせ改善について',
  $body${{会社宛名}}

突然のご連絡失礼いたします。
PiscaCreate株式会社の山田です。

{{業種向け}}貴社のGoogleマップ・公式サイトを拝見し、
問い合わせ・集客導線の改善余地があると感じ、ご連絡いたしました。

・Google口コミ / MEO の改善
・スマホ表示・問い合わせフォームの改善
・LINE / SNS 導線の設計

15分ほどお電話またはオンラインで、
具体的な改善案をご共有できればと思います。

ご多忙のところ恐れ入りますが、
ご検討のほどよろしくお願いいたします。

{{署名}}$body$, 1
where not exists (select 1 from public.outreach_templates where channel = 'email');
