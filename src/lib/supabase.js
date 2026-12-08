import { createClient } from '@supabase/supabase-js';
import { createDedupeFetch } from './dedupe.js';
import { localName } from './i18n.js';

// Публичный (publishable) ключ можно держать в браузере: доступ к данным закрыт правилами RLS «только владелец».
const URL = 'https://ozgorwowudjhyvdncilu.supabase.co';
const KEY = 'sb_publishable__m_20U0l39X58kjoO9RjFw_fTEIu36-';

// счётчик изменений из приложения: по нему сверка операций понимает, что ждать минуту нельзя
let changed = 0;
export const opsChanges = () => changed;
// сверка операций сообщает сюда, свежая ли она (подключается из opsstore.js)
let freshSince = () => null;
export const setFreshSince = (f) => { freshSince = f; };

// Названия категорий и счетов на языке приложения.
// К чтению этих таблиц с полем name добавляется поле names ({ru, uk, en}), а в ответе name заменяется переводом.
// Исходное название остаётся в raw_name: по нему код узнаёт служебные категории (Uncategorized, Salary, FX income).
// Пока в базе нет поля names (SQL не выполнен), всё работает как раньше.
const NAMED = /\/rest\/v1\/(categories|accounts)$/;
let namesOn = true;
export const hasNames = () => namesOn;
export const noNames = () => { namesOn = false; };
async function namesFetch(input, init = {}) {
  const url = String(input?.url ?? input);
  const method = (init.method ?? input?.method ?? 'GET').toUpperCase();
  if (method !== 'GET' || !namesOn || !NAMED.test(url.split('?')[0])) return fetch(input, init);
  const u = new globalThis.URL(url);
  const sel = u.searchParams.get('select') || '';
  if (!/(^|,)name(,|$)/.test(sel)) return fetch(input, init);
  u.searchParams.set('select', sel + ',names');
  const r = await fetch(u.toString(), init);
  if (r.status === 400 && /names/.test(await r.clone().text())) { namesOn = false; return fetch(input, init); }
  if (!r.ok) return r;
  const data = await r.json();
  const fix = (x) => (x && typeof x === 'object' ? { ...x, raw_name: x.name, name: localName(x) } : x);
  const h = new Headers(r.headers); h.delete('content-length'); h.delete('content-encoding');
  return new Response(JSON.stringify(Array.isArray(data) ? data.map(fix) : fix(data)), { status: r.status, statusText: r.statusText, headers: h });
}

// Запись с переводами названия: если поля names в базе ещё нет, повторяем без него
// plain — что записать без переводов (например, с новым name вместо них)
export async function withNames(run, row, names, plain = row) {
  if (!names || !namesOn) return run(plain);
  const r = await run({ ...row, names });
  if (r.error && /names/.test(r.error.message || '')) { namesOn = false; return run(plain); }
  return r;
}

export const sb = createClient(URL, KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  global: { fetch: createDedupeFetch(namesFetch, { onOpsChange: () => { changed += 1; }, freshSince: () => freshSince() }) }
});
