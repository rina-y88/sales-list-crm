-- ============================================================
-- 顧客番号（customer_no）追加
-- 再実行しても安全（idempotent）
-- ============================================================

-- 採番用シーケンス
create sequence if not exists public.leads_customer_no_seq;

-- カラム追加
alter table public.leads
  add column if not exists customer_no bigint;

-- 既存レコードに created_at 昇順で連番を振る（未採番のもののみ）
with numbered as (
  select id,
         row_number() over (order by created_at asc, id asc) as rn
  from public.leads
  where customer_no is null
)
update public.leads l
set customer_no = n.rn + coalesce((select max(customer_no) from public.leads where customer_no is not null), 0)
from numbered n
where l.id = n.id;

-- シーケンスを現在の最大値の次から開始
select setval(
  'public.leads_customer_no_seq',
  coalesce((select max(customer_no) from public.leads), 0) + 1,
  false
);

-- DEFAULT を設定（INSERT 時に自動採番）
alter table public.leads
  alter column customer_no set default nextval('public.leads_customer_no_seq');

-- トリガー関数：INSERT 時に customer_no が NULL なら自動採番
create or replace function public.assign_customer_no()
returns trigger language plpgsql as $$
begin
  if new.customer_no is null then
    new.customer_no := nextval('public.leads_customer_no_seq');
  end if;
  return new;
end;
$$;

drop trigger if exists leads_assign_customer_no on public.leads;

create trigger leads_assign_customer_no
  before insert on public.leads
  for each row execute function public.assign_customer_no();
