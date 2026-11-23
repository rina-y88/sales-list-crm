-- 特定電子メール法対応：メール取得元・営業お断り・配信停止
alter table public.leads
  add column if not exists email_source text
    check (email_source in ('business_card', 'public_website', 'contact_form', 'inquiry', 'other')),
  add column if not exists email_source_note text,
  add column if not exists ad_refusal boolean not null default false,
  add column if not exists opted_out_at timestamptz;

comment on column public.leads.email_source is 'メールアドレスの取得元（business_card/public_website/contact_form/inquiry/other）';
comment on column public.leads.email_source_note is '取得元のメモ（例：2026/11 異業種交流会で名刺交換）';
comment on column public.leads.ad_refusal is 'サイトやフォームに「営業お断り」の表記がある';
comment on column public.leads.opted_out_at is '配信停止の連絡を受けた日時（null＝停止していない）';

create index if not exists leads_opted_out_at_idx
  on public.leads (opted_out_at)
  where opted_out_at is not null;
