-- Подключённые приложения (пока только Garage): Garage видит операции одной категории за текущий месяц и ничего больше.
-- Подключение: в Aurum владелец создаёт одноразовый код (живёт 10 минут) и вводит его в Garage.
-- Сервер Garage обменивает код на постоянную связь, отдавая хэш своего секрета; сам секрет в Aurum не хранится.
-- Отключить можно из Aurum (status = revoked) или из Garage (app_link_revoke).

create table public.app_links (
  id            bigint generated always as identity primary key,
  app           text not null default 'garage' check (app in ('garage')),
  category_id   bigint not null references public.categories(id),
  status        text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  code_hash     text,                       -- sha256 кода подключения (hex), только пока pending
  code_expires  timestamptz,
  attempts      integer not null default 0, -- неверные попытки ввода кода
  secret_hash   text unique,                -- sha256 секрета сервера Garage (hex), после подключения
  created_at    timestamptz not null default now(),
  claimed_at    timestamptz,
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

alter table public.app_links enable row level security;
create policy "owner only" on public.app_links for all
  using (auth.uid() = '6a19c40b-05af-4ce4-ac73-9a2d3476767a'::uuid)
  with check (auth.uid() = '6a19c40b-05af-4ce4-ac73-9a2d3476767a'::uuid);

create or replace function public.app_hash(p text) returns text
  language sql immutable set search_path = public as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- Garage вводит код: при успехе связь становится активной. Неверный код считается попыткой для всех ожидающих кодов,
-- после 5 попыток коды перестают работать (подбор невозможен). Ответ: {ok, category} или {ok:false, error}.
create or replace function public.app_link_claim(p_code text, p_secret_hash text) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare l public.app_links;
begin
  if p_secret_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'bad_secret'); end if;
  select * into l from public.app_links
   where status = 'pending' and code_expires > now() and attempts < 5
     and code_hash = public.app_hash(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')))
   for update;
  if l.id is null then
    update public.app_links set attempts = attempts + 1 where status = 'pending';
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  update public.app_links set status = 'active', secret_hash = p_secret_hash, code_hash = null, code_expires = null, claimed_at = now()
   where id = l.id;
  return jsonb_build_object('ok', true, 'category', (select name from public.categories where id = l.category_id));
end $$;

-- Операции категории связи за текущий месяц по киевскому времени: расходы и возвраты в гривнах.
create or replace function public.garage_fuel_feed(p_secret text)
  returns table (id uuid, date timestamptz, action text, amount numeric, note text, account_id bigint, account text)
  language plpgsql security definer set search_path = public as $$
declare l public.app_links; m timestamptz := date_trunc('month', now() at time zone 'Europe/Kyiv') at time zone 'Europe/Kyiv';
begin
  select * into l from public.app_links where secret_hash = public.app_hash(coalesce(p_secret, '')) and status = 'active';
  if l.id is null then raise exception 'not_linked' using errcode = '28000'; end if;
  update public.app_links set last_used_at = now() where app_links.id = l.id;
  return query
    select t.id, t.date, t.action, t.amount, coalesce(t.note, ''), t.account_id, coalesce(a.name, '')
      from public.transactions t left join public.accounts a on a.id = t.account_id
     where t.category_id = l.category_id and t.action in ('EXPENSE', 'RETURN') and t.currency = 'UAH' and t.date >= m
     order by t.date;
end $$;

-- Garage сам отключается: связь помечается отозванной.
create or replace function public.app_link_revoke(p_secret text) returns void
  language sql security definer set search_path = public as $$
  update public.app_links set status = 'revoked', revoked_at = now()
   where secret_hash = public.app_hash(coalesce(p_secret, '')) and status = 'active'
$$;

revoke all on function public.app_link_claim(text, text), public.garage_fuel_feed(text), public.app_link_revoke(text) from public;
grant execute on function public.app_link_claim(text, text), public.garage_fuel_feed(text), public.app_link_revoke(text) to anon, authenticated;
