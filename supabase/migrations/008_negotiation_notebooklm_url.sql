alter table public.negotiation_logs
  add column if not exists notebook_lm_url text;
