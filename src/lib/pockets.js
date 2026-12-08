// Конверт с кармашками: в одном физическом конверте лежат деньги нескольких категорий.
// Связь «категория → конверт» — categories.target_account_id, у конверта может быть много категорий.
// Чей кармашек у операции — transactions.pocket_id; если его нет, расход с конверта идёт в кармашек своей категории,
// а в конверте с одной категорией всё идёт в неё. Остальное — «Общее» (ключ 0).
import { _t } from './i18n.js';

export const GENERAL = 0;

// группы для списков: конверт и его категории по порядку; категории без конверта — отдельно
export function envGroups(cats, envs) {
  const byEnv = new Map(envs.map((e) => [e.id, []]));
  const none = [];
  for (const c of cats) (byEnv.get(c.env) ?? none).push(c);
  const groups = envs.map((env) => ({ env, cats: byEnv.get(env.id) }))
    .sort((a, b) => (a.cats.length ? 0 : 1) - (b.cats.length ? 0 : 1) || minOrder(a.cats) - minOrder(b.cats) || a.env.name.localeCompare(b.env.name));
  return { groups, none };
}
const minOrder = (l) => (l.length ? Math.min(...l.map((c) => c.order ?? 0)) : 1e9);

// конверт → id его категорий
export function envCats(cats) {
  const m = new Map();
  for (const c of cats) if (c.env) { if (!m.has(c.env)) m.set(c.env, []); m.get(c.env).push(c.id); }
  return m;
}

// чей кармашек у одной стороны операции в конверте env
function pocketFor(t, env, own) {
  const list = own.get(env) ?? [];
  if (t.pocket_id != null && list.includes(t.pocket_id)) return t.pocket_id;
  if (t.action !== 'INCOME' && t.category_id != null && list.includes(t.category_id)) return t.category_id;
  return list.length === 1 ? list[0] : GENERAL;
}

// остатки кармашков: Map конверт → Map кармашек → сумма
export function pocketBalances(rows, cats) {
  const own = envCats(cats);
  const out = new Map();
  const add = (env, t, v) => {
    if (!own.has(env) && !out.has(env)) return;
    const k = pocketFor(t, env, own);
    if (!out.has(env)) out.set(env, new Map());
    const m = out.get(env); m.set(k, (m.get(k) ?? 0) + v);
  };
  const envIds = new Set(own.keys());
  for (const t of rows) {
    const a = Number(t.amount) || 0;
    if (t.action === 'TRANSFER') {
      if (envIds.has(t.to_account_id)) add(t.to_account_id, t, Number(t.to_amount ?? a) || 0);
      if (envIds.has(t.from_account_id)) add(t.from_account_id, t, -a);
    } else if (envIds.has(t.account_id)) add(t.account_id, t, t.action === 'EXPENSE' ? -a : a);
  }
  return out;
}

// список кармашков конверта для показа: категории по порядку, «Общее» — только если там не ноль
export function pocketList(envId, cats, bal) {
  const m = bal.get(envId) ?? new Map();
  const l = cats.filter((c) => c.env === envId).map((c) => ({ id: c.id, name: c.name, icon: c.icon, amount: r2(m.get(c.id) ?? 0) }));
  const g = r2(m.get(GENERAL) ?? 0);
  if (Math.abs(g) >= 0.5) l.push({ id: GENERAL, name: _t('Общее'), icon: 'mail', amount: g });
  return l;
}
const r2 = (v) => Math.round(v * 100) / 100;
