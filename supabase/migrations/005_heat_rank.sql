-- 激アツ度ランク
alter table public.leads
  add column if not exists heat_rank text;
