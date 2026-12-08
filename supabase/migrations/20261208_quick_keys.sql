-- Быстрый ввод трат с чужого iPhone (жена): виджет «Команды» и страница quick.html.
-- Вместо входа в аккаунт — отдельный ключ. Он умеет только добавлять расходы на разрешённые счета.
-- В базе хранится только sha256 ключа; сам ключ показывается один раз, при создании.
-- Таблица закрыта для приложения (RLS без правил): читает её только функция quick.
-- Отозвать ключ: update public.quick_keys set revoked = true where name = 'Жена';

create table if not exists public.quick_keys (
  id           bigint generated always as identity primary key,
  name         text not null,
  token_hash   text not null unique,      -- sha256 ключа (hex)
  accounts     bigint[] not null,         -- счета, на которые можно записывать; первый — по умолчанию
  revoked      boolean not null default false,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.quick_keys enable row level security;
revoke all on public.quick_keys from anon, authenticated;

-- ключ для жены: счета Wallet N (36) и Cash (3). Скопируйте его из результата, второй раз он не покажется.
with t as (select encode(extensions.gen_random_bytes(24), 'hex') as token),
ins as (
  insert into public.quick_keys (name, token_hash, accounts)
  select 'Жена', encode(extensions.digest(token, 'sha256'), 'hex'), array[36, 3]::bigint[] from t
)
select token as key from t;
