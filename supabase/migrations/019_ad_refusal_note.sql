-- 営業お断りを自動で検出したときの根拠（どのページのどの文か）
alter table public.leads
  add column if not exists ad_refusal_note text;

comment on column public.leads.ad_refusal_note is '営業お断りの根拠（自動検出した文とページURL、または手入力のメモ）';
