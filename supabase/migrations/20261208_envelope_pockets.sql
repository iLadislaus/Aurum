-- 13 конвертов → 6 конвертов с кармашками (категории остаются, у каждой свой кармашек в общем конверте).
-- Запускать один раз, до выхода версии с pocket_id. Всё в одной транзакции.
begin;

-- 1. Кармашек у операции: чьи это деньги в общем конверте
alter table public.transactions add column if not exists pocket_id bigint references public.categories(id) on delete set null;

-- 2. Перевод «конверт → конверт» (был один: Health → Credit) проводим через Cash, чтобы у каждой стороны был свой кармашек
with x as (
  select t.* from public.transactions t
  join public.accounts f on f.id = t.from_account_id and f.block = 'env'
  join public.accounts a on a.id = t.to_account_id and a.block = 'env'
  where t.action = 'TRANSFER'
), ins as (
  insert into public.transactions (date, action, amount, currency, note, from_account_id, to_account_id)
  select date, 'TRANSFER', amount, currency, coalesce(nullif(note, ''), 'Перевод между конвертами'), from_account_id, 3 from x
  union all
  select date, 'TRANSFER', amount, currency, coalesce(nullif(note, ''), 'Перевод между конвертами'), 3, to_account_id from x
  returning id
)
delete from public.transactions where id in (select id from x);

-- 3. История: пока у каждого конверта одна категория, все его движения — в кармашек этой категории
update public.transactions t set pocket_id = c.id
from public.categories c
where t.pocket_id is null and c.type = 'EXPENSE'
  and c.target_account_id = coalesce(
    case when t.action = 'TRANSFER' then null else t.account_id end,
    (select a.id from public.accounts a where a.block = 'env' and a.id = t.to_account_id),
    (select a.id from public.accounts a where a.block = 'env' and a.id = t.from_account_id));

-- 4. Слияние: конверт, который уходит → конверт, который остаётся
create temp table env_merge (old_id bigint primary key, new_id bigint) on commit drop;
insert into env_merge values
  (7, 5),    -- Credit        → Обязательные
  (12, 9),   -- Digital       → Дом и техника
  (14, 4),   -- Care myself   → Здоровье и уход
  (8, 4),    -- Sport         → Здоровье и уход
  (11, 13),  -- Gifts         → Семья и подарки
  (15, 10),  -- Entertainment → Личное
  (16, 10);  -- Study         → Личное

update public.transactions t set account_id = m.new_id from env_merge m where t.account_id = m.old_id;
update public.transactions t set from_account_id = m.new_id from env_merge m where t.from_account_id = m.old_id;
update public.transactions t set to_account_id = m.new_id from env_merge m where t.to_account_id = m.old_id;
update public.rules r set from_account_id = m.new_id from env_merge m where r.from_account_id = m.old_id;
update public.rules r set to_account_id = m.new_id from env_merge m where r.to_account_id = m.old_id;
update public.recurring_payments p set account_id = m.new_id from env_merge m where p.account_id = m.old_id;
update public.debt_payments p set account_id = m.new_id from env_merge m where p.account_id = m.old_id;
update public.categories c set target_account_id = m.new_id from env_merge m where c.target_account_id = m.old_id;

-- 5. Новые названия и значки шести конвертов
update public.accounts set name = 'Обязательные', icon = 'bank' where id = 5;
update public.accounts set name = 'Транспорт', icon = 'car' where id = 6;
update public.accounts set name = 'Дом и техника', icon = 'sofa' where id = 9;
update public.accounts set name = 'Здоровье и уход', icon = 'health' where id = 4;
update public.accounts set name = 'Семья и подарки', icon = 'family' where id = 13;
update public.accounts set name = 'Личное', icon = 'cloth' where id = 10;

-- 6. Пустые старые конверты больше не нужны (операций на них уже нет)
delete from public.accounts where id in (select old_id from env_merge);

commit;
