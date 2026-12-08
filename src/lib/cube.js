// Конструктор сводной: строки в один или два уровня (категория, магазин, счёт, обязательность, день недели),
// столбцы (месяцы, недели, дни недели, счета или один итог), значение (сумма, операций, средний чек, доля) и фильтры.
// Чистая функция: на вход данные loadReportData(), на выход дерево строк (его же берёт выгрузка в Excel)
import { _t, lang, DAYS, DAYS_SHORT } from './i18n.js';
import { ledger, addDays } from './report.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const WHATS = [['exp', _t('Расходы')], ['inc', _t('Доходы')], ['all', _t('Всё')]];
export const DIMS = [['cat', _t('Категория')], ['env', _t('Конверт')], ['shop', _t('Магазин')], ['acc', _t('Счёт')], ['mand', _t('Обязательность')], ['wd', _t('День недели')]];
export const COLS = [['month', _t('Месяцы')], ['week', _t('Недели')], ['wd', _t('Дни недели')], ['acc', _t('Счета')], ['none', _t('Итог')]];
export const VALS = [['sum', _t('Сумма')], ['cnt', _t('Операций')], ['avg', _t('Средний чек')], ['share', _t('Доля')]];
export const TOTALS = [['both', _t('Строк и столбцов')], ['rows', _t('Только строк')], ['none', _t('Без итогов')]];
export const WD = lang !== 'ru' ? DAYS.map((x) => x[0].toUpperCase() + x.slice(1)) : ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const WDS = lang !== 'ru' ? DAYS_SHORT : ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const DEF = { what: 'exp', rows: ['cat', 'shop'], cols: 'month', val: 'sum', sort: 'sum', totals: 'both', heat: true, f: { cats: [], accs: [], shop: '', min: '', max: '', mand: '' } };

// магазин: название операции без «скасування.» и подобного; один магазин в разном регистре — одна строка
const shopName = (o) => (o.note || '').trim().replace(/^(скасування\.|повернення платежу|возврат\.?|платіж)\s*/i, '').trim();
const wdOf = (day) => (new Date(day + 'T12:00:00').getDay() + 6) % 7;
const fmtD = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

// столбцы: from/to для дат, key для остальных
function columns(cfg, months, from, to, am, facts) {
  if (cfg.cols === 'month') return months.map((m) => ({ key: m.ym, label: m.label, from: m.from, to: m.to }));
  if (cfg.cols === 'week') {
    const out = [];
    let a = addDays(from, -wdOf(from));
    while (a <= to) { const z = addDays(a, 6); out.push({ key: a, label: fmtD(a < from ? from : a), from: a, to: z }); a = addDays(a, 7); }
    return out;
  }
  if (cfg.cols === 'wd') return WDS.map((l, i) => ({ key: i, label: l }));
  if (cfg.cols === 'acc') {
    const m = new Map();
    for (const x of facts) { const id = x.op.account_id ?? 0; m.set(id, (m.get(id) ?? 0) + Math.abs(x.v)); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => ({ key: id, label: am.get(id)?.name || _t('Без счёта') }));
  }
  return [{ key: 'all', label: _t('Сумма') }];
}

export function cube(raw, period, months, cfg) {
  const { rows: L, cm, am } = ledger(raw);
  const f = cfg.f || DEF.f;
  // за какие дни: по месяцам — все месяцы таблицы, иначе ровно выбранный период
  const from = cfg.cols === 'month' ? months[0].from : period.from;
  const to = cfg.cols === 'month' ? months.at(-1).to : period.to;
  const cats = new Set(f.cats), accs = new Set(f.accs), q = (f.shop || '').trim().toLowerCase();
  const min = f.min === '' || f.min == null ? null : Number(f.min), max = f.max === '' || f.max == null ? null : Number(f.max);
  const facts = [];
  for (const x of L) {
    if (x.day < from || x.day > to) continue;
    if (x.type !== 'exp' && x.type !== 'inc') continue;
    if (cfg.what !== 'all' && x.type !== cfg.what) continue;
    if (cats.size && !cats.has(x.cat)) continue;
    if (accs.size && !accs.has(x.op.account_id)) continue;
    const mand = !!cm.get(x.cat)?.is_mandatory;
    if (f.mand && (x.type !== 'exp' || (f.mand === 'm') !== mand)) continue;
    if (q && !shopName(x.op).toLowerCase().includes(q) && !(x.op.comment || '').toLowerCase().includes(q)) continue;
    if (min != null && x.amount < min) continue;
    if (max != null && x.amount > max) continue;
    facts.push({ ...x, v: cfg.what === 'all' && x.type === 'exp' ? -x.amount : x.amount, mand });
  }
  const cols = columns(cfg, months, from, to, am, facts);
  const colOf = (x) => {
    if (cfg.cols === 'month' || cfg.cols === 'week') return cols.findIndex((c) => x.day >= c.from && x.day <= c.to);
    if (cfg.cols === 'wd') return wdOf(x.day);
    if (cfg.cols === 'acc') return cols.findIndex((c) => c.key === (x.op.account_id ?? 0));
    return 0;
  };
  const dim = (d, x) => {
    if (d === 'cat') { const c = cm.get(x.cat); return { key: 'c' + x.cat, name: c?.name || _t('Без категории'), icon: c?.icon || 'tag', sort: c?.name || '' }; }
    // конверт категории: в нём лежат деньги на эту категорию; доходы и категории без конверта — своими строками
    if (d === 'env') {
      if (x.type === 'inc') return { key: 'ei', name: _t('Доходы'), icon: 'coin', sort: '~~' };
      const e = am.get(cm.get(x.cat)?.target_account_id);
      return e ? { key: 'e' + e.id, name: e.name, icon: 'mail', sort: e.name } : { key: 'e0', name: _t('Без конверта'), icon: 'cash', sort: '~' };
    }
    if (d === 'shop') { const n = shopName(x.op); return { key: 's' + n.toLowerCase(), name: n || _t('Без названия'), icon: 'cart', logo: !!n, sort: n.toLowerCase() }; }
    if (d === 'acc') { const a = am.get(x.op.account_id); return { key: 'a' + (x.op.account_id ?? 0), name: a?.name || _t('Без счёта'), icon: 'wallet', sort: a?.name || '' }; }
    if (d === 'mand') { const k = x.type === 'inc' ? 'i' : x.mand ? 'm' : 'o'; return { key: 'm' + k, name: { i: _t('Доходы'), m: _t('Обязательные'), o: _t('Необязательные') }[k], icon: k === 'm' ? 'lock' : 'tag', sort: k }; }
    const w = wdOf(x.day); return { key: 'w' + w, name: WD[w], icon: 'calendar', sort: w };
  };
  const n = cols.length;
  const blank = () => ({ s: 0, ops: [], ids: new Set() });
  const add = (c, x) => { c.s = r2(c.s + x.v); c.ops.push({ ...x.op, part: x.amount }); c.ids.add(x.op.id); };
  const node = (d) => ({ ...d, cells: Array.from({ length: n }, blank), total: blank(), kids: new Map() });
  const top = new Map(), tot = Array.from({ length: n }, blank), grand = blank();
  const [d1, d2] = cfg.rows;
  for (const x of facts) {
    const i = colOf(x);
    if (i < 0) continue;
    const a = dim(d1, x);
    if (!top.has(a.key)) top.set(a.key, node(a));
    const e = top.get(a.key);
    add(e.cells[i], x); add(e.total, x); add(tot[i], x); add(grand, x);
    if (d2) {
      const b = dim(d2, x);
      if (!e.kids.has(b.key)) e.kids.set(b.key, node(b));
      const k = e.kids.get(b.key); add(k.cells[i], x); add(k.total, x);
    }
  }
  // значение ячейки по выбранной мере
  // доля: от суммы оборота (для «Всё» доходы и расходы складываем по модулю)
  const G = (cfg.what === 'all' ? facts.reduce((t, x) => t + Math.abs(x.v), 0) : Math.abs(grand.s)) || 1;
  const val = (c) => (cfg.val === 'cnt' ? c.ids.size : cfg.val === 'avg' ? (c.ids.size ? r2(c.s / c.ids.size) : 0) : cfg.val === 'share' ? Math.round((c.s / G) * 1000) / 10 : c.s);
  const out = (c) => ({ v: val(c), s: c.s, n: c.ids.size, ops: c.ops });
  const order = (list) => list.sort(cfg.sort === 'az' ? (x, y) => (typeof x.sort === 'number' ? x.sort - y.sort : String(x.sort).localeCompare(String(y.sort), 'ru')) : (x, y) => Math.abs(y.total.s) - Math.abs(x.total.s));
  // много строк: показываем первые, остальное одной строкой
  const fold = (list, lim, label) => {
    if (list.length <= lim) return list;
    const rest = list.slice(lim - 1), r = node({ key: 'rest', name: `${label} (${rest.length})`, icon: 'tag', rest: true });
    for (const e of rest) { e.cells.forEach((c, i) => { r.cells[i].s = r2(r.cells[i].s + c.s); r.cells[i].ops.push(...c.ops); c.ids.forEach((id) => r.cells[i].ids.add(id)); }); r.total.s = r2(r.total.s + e.total.s); r.total.ops.push(...e.total.ops); e.total.ids.forEach((id) => r.total.ids.add(id)); }
    return [...list.slice(0, lim - 1), r];
  };
  const shape = (e) => ({ key: e.key, name: e.name, icon: e.icon, logo: e.logo, rest: e.rest, cells: e.cells.map(out), total: out(e.total), share: Math.round((Math.abs(e.total.s) / G) * 100) });
  const rows = fold(order([...top.values()]), 40, _t('Остальное')).map((e) => ({ ...shape(e), kids: d2 ? fold(order([...e.kids.values()]), 12, _t('Остальные')).map(shape) : [] }));
  const top1 = Math.max(0, ...rows.flatMap((e) => e.cells.map((c) => Math.abs(c.v))));
  const kmax = Math.max(0, ...rows.flatMap((e) => e.kids.flatMap((k) => k.cells.map((c) => Math.abs(c.v)))));
  return { cols, rows, totals: tot.map(out), grand: out(grand), max: top1, kmax, count: facts.length, from, to };
}

// подпись столбцов для заголовка: «× месяц», «× неделя»…
export const COLNAME = { month: _t('месяц'), week: _t('неделя'), wd: _t('день недели'), acc: _t('счёт'), none: _t('итог') };

// заголовок таблицы: «Расходы: категория › магазин × месяц, ₴»
const nm = (list, k) => list.find((x) => x[0] === k)?.[1] ?? '';
export const titleOf = (cfg) => _t('{a}: {b} × {c}{d}{e}', { a: nm(WHATS, cfg.what), b: cfg.rows.map((d) => nm(DIMS, d).toLowerCase()).join(' › '), c: COLNAME[cfg.cols], d: cfg.val === 'sum' || cfg.val === 'avg' ? ', ₴' : '', e: cfg.val === 'cnt' ? ', операций' : cfg.val === 'avg' ? ' (средний чек)' : cfg.val === 'share' ? ', доля' : '' });

// настройки конструктора и «Мои отчёты» живут в браузере
export const KEY = 'aurum.pivot.v1';
export function readCfg() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* нет хранилища */ }
  const cur = { ...JSON.parse(JSON.stringify(DEF)), ...(s.cur || {}) };
  cur.f = { ...DEF.f, ...(s.cur?.f || {}) };
  if (!Array.isArray(cur.rows) || !cur.rows.length) cur.rows = [...DEF.rows];
  return { cur, mine: Array.isArray(s.mine) ? s.mine : [] };
}

// лист Excel: таблица как на экране (раскрыты все строки второго уровня)
export function cubeSheet(raw, period, months, cfg) {
  const C = cube(raw, period, months, cfg);
  const two = cfg.rows.length > 1;
  const showTot = cfg.totals !== 'none' && cfg.cols !== 'none', showShare = cfg.totals !== 'none' && cfg.val !== 'share';
  const n = C.cols.length;
  const head = [cfg.rows.map((d) => nm(DIMS, d)).join(' › '), ...C.cols.map((c) => c.label), ...(showTot ? ['Итого'] : []), ...(showShare ? ['Доля'] : [])];
  const vf = cfg.val === 'cnt' ? '0' : cfg.val === 'share' ? '0.0%' : null;
  const num = (v) => (cfg.val === 'share' ? v / 100 : v);
  const fm = {};
  if (vf) for (let i = 1; i <= n + (showTot ? 1 : 0); i++) fm[i] = vf;
  if (showShare) fm[n + (showTot ? 2 : 1)] = '0%';
  const line = (e, pre = '') => [pre + e.name, ...e.cells.map((c) => num(c.v)), ...(showTot ? [num(e.total.v)] : []), ...(showShare ? [e.share / 100] : [])];
  const rows = [];
  for (const e of C.rows) {
    rows.push({ kind: two ? 'group' : undefined, cells: line(e), fmt: fm });
    if (two) for (const k of e.kids) rows.push({ cells: line(k, '    '), fmt: fm });
  }
  if (cfg.totals === 'both') rows.push({ kind: 'total', cells: [_t('Итого'), ...C.totals.map((c) => num(c.v)), ...(showTot ? [num(C.grand.v)] : []), ...(showShare ? [1] : [])], fmt: fm });
  const f = cfg.f || {};
  const cn = (id) => raw.cats.find((c) => c.id === id)?.name ?? '?', an = (id) => raw.accounts.find((a) => a.id === id)?.name ?? '?';
  const flt = [f.cats?.length && _t('категории: ') + f.cats.map(cn).join(', '), f.accs?.length && _t('счета: ') + f.accs.map(an).join(', '), f.shop && _t('текст: «{a}»', { a: f.shop }),
    f.min !== '' && f.min != null && _t('от {a} ₴', { a: f.min }), f.max !== '' && f.max != null && _t('до {a} ₴', { a: f.max }), f.mand && (f.mand === 'm' ? _t('только обязательные') : _t('только необязательные'))].filter(Boolean);
  return { title: _t('Сводная: {a}', { a: titleOf(cfg) }), sub: period.label + (flt.length ? _t(' · фильтры: ') + flt.join('; ') : ''), head, rows, widths: [280, ...C.cols.map(() => 92), ...(showTot ? [110] : []), ...(showShare ? [70] : [])] };
}
