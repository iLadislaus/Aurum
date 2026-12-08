-- Семейный доступ: владелец приглашает человека по Gmail, и тот, войдя через Google с этим адресом,
-- получает полный доступ к тем же данным (счета, операции, бюджет, настройки).
-- Управлять списком семьи (приглашать и удалять) может только владелец.
-- Удалить человека из семьи = доступ пропадает сразу, при следующем запросе.

create table if not exists public.family_members (
  email        text primary key check (email = lower(email) and email like '%@%'),
  added_at     timestamptz not null default now(),
  user_id      uuid,                 -- заполняется при первом входе
  joined_at    timestamptz,
  last_seen_at timestamptz
);
alter table public.family_members enable row level security;

-- есть ли у вошедшего доступ к данным: владелец или член семьи с подтверждённым адресом
create or replace function public.is_family() returns boolean
  language sql stable security definer set search_path = public as $$
  select auth.uid() = '6a19c40b-05af-4ce4-ac73-9a2d3476767a'::uuid
      or exists (
        select 1 from public.family_members f join auth.users u on lower(u.email) = f.email
        where u.id = auth.uid() and u.email_confirmed_at is not null
      )
$$;
revoke all on function public.is_family() from public, anon;
grant execute on function public.is_family() to authenticated;

-- приложение при входе: кто я ('owner' | 'member' | null) и отметка, что член семьи заходил
create or replace function public.family_me() returns text
  language plpgsql volatile security definer set search_path = public as $$
declare me text;
begin
  if auth.uid() = '6a19c40b-05af-4ce4-ac73-9a2d3476767a'::uuid then return 'owner'; end if;
  if not public.is_family() then return null; end if;
  select lower(email) into me from auth.users where id = auth.uid();
  update public.family_members set user_id = auth.uid(), joined_at = coalesce(joined_at, now()), last_seen_at = now() where email = me;
  return 'member';
end $$;
revoke all on function public.family_me() from public, anon;
grant execute on function public.family_me() to authenticated;

-- список семьи: видят все, у кого есть доступ; менять — только владелец
create policy "family read" on public.family_members for select using ((select public.is_family()));
create policy "owner manage" on public.family_members for all
  using (auth.uid() = '6a19c40b-05af-4ce4-ac73-9a2d3476767a'::uuid)
  with check (auth.uid() = '6a19c40b-05af-4ce4-ac73-9a2d3476767a'::uuid);

-- все данные: вместо «только владелец» — «владелец и семья»
do $$
declare t text;
begin
  foreach t in array array['accounts','app_links','app_settings','budget_distribution','budget_distribution_month','budgets',
    'categories','debt_payments','debts','merchant_brands','mono_card_state','mono_state','recurring_payments','rules',
    'transaction_splits','transactions'] loop
    execute format('drop policy if exists "owner only" on public.%I', t);
    execute format('drop policy if exists "family" on public.%I', t);
    execute format('create policy "family" on public.%I for all to authenticated using ((select public.is_family())) with check ((select public.is_family()))', t);
  end loop;
end $$;

-- mono_skip: семья плюс второй (старый) вход владельца, как было
drop policy if exists "owner only" on public.mono_skip;
drop policy if exists "family" on public.mono_skip;
create policy "family" on public.mono_skip for all to authenticated
  using ((select public.is_family()) or auth.uid() = '87c04c71-67ca-4fc4-bfb4-c9c3cf451ae9'::uuid)
  with check ((select public.is_family()) or auth.uid() = '87c04c71-67ca-4fc4-bfb4-c9c3cf451ae9'::uuid);

-- удалённые операции: только чтение
drop policy if exists "owner read" on public.transactions_deleted;
drop policy if exists "family read" on public.transactions_deleted;
create policy "family read" on public.transactions_deleted for select to authenticated using ((select public.is_family()));
