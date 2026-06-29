-- 商談記録に提案資料 URL を追加
alter table public.negotiation_logs
  add column if not exists proposal_url text;
