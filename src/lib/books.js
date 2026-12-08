// Учётные отчёты как в 1С: оборотно-сальдовая ведомость по счетам, движение денег (ДДС) и сводная таблица.
// Чистые функции: на вход данные loadReportData(), на выход строки таблиц (их же берёт выгрузка в Excel)
import { _t } from './i18n.js';
import { ledger, dayKey, ymOf, ymStart, ymEnd, MON, addDays } from './report.js';

const r2 = (v) => Math.round(v * 100) / 100;
const isCorr = (name) => /balanc|corect|correct|корректир|коригув/i.test(name || '');

// месяцы для таблиц по месяцам: месяц → полгода до него, квартал и год → их месяцы, свой период → его месяцы (не больше 12)
export function monthsOf(period) {
  let a = ymOf(period.from); const z = ymOf(period.to);
  if (period.kind === 'm') a = z - 5;
  a = Math.max(a, z - (period.kind === 'r' ? 23 : 11)); // свой период — до двух лет помесячно
  const out = [];
  // свой период режем по его границам: первый и последний месяц могут быть неполными
  const cut = period.kind === 'r';
  for (let v = a; v <= z; v++) out.push({ ym: v, label: `${MON[v % 12]} ${String(Math.floor(v / 12)).slice(2)}`, from: cut && ymStart(v) < period.from ? period.from : ymStart(v), to: cut && ymEnd(v) > period.to ? period.to : ymEnd(v) });
  return out;
}

// изменения остатков: по каждой операции, какие счета и на сколько она сдвинула
function moves(raw) {
  const out = [];
  for (const o of raw.ops) {
    const day = dayKey(o.date), a = Number(o.amount);
    if (o.action === 'TRANSFER') {
      if (o.from_account_id != null && o.from_account_id === o.to_account_id) continue; // объединённая банковская пара
      if (o.from_account_id != null) out.push({ day, acc: o.from_account_id, v: -a, op: o });
      if (o.to_account_id != null) out.push({ day, acc: o.to_account_id, v: Number(o.to_amount ?? o.amount), op: o });
    } else if (o.account_id != null) out.push({ day, acc: o.account_id, v: o.action === 'EXPENSE' ? -a : a, op: o });
  }
  return out;
}

const GROUPS = [['card', _t('Карты и наличные')], ['env', _t('Конверты')], ['debt', _t('Долги')], ['fx', _t('Валютные счета')]];
const groupOf = (a) => (a.is_debt ? 'debt' : a.is_foreign ? 'fx' : a.block === 'env' && !a.is_monobank ? 'env' : 'card');

// ОСВ: остаток на начало + приход − расход = остаток на конец. Остатки считаем от сегодняшнего назад
export function osv(raw, period, today = dayKey(new Date())) {
  const bal = new Map(raw.balances.map((b) => [b.id, Number(b.balance)]));
  const mv = moves(raw);
  const end = period.to < today ? period.to : today;
  const rows = raw.accounts.map((a) => {
    const my = mv.filter((m) => m.acc === a.id);
    const now = bal.get(a.id) ?? 0;
    const after = (d) => my.filter((m) => m.day > d).reduce((s, m) => s + m.v, 0);
    const inP = my.filter((m) => m.day >= period.from && m.day <= end);
    const start = r2(now - after(addDays(period.from, -1)));
    const fin = r2(now - after(end));
    const inc = r2(inP.filter((m) => m.v > 0).reduce((s, m) => s + m.v, 0));
    const out = r2(-inP.filter((m) => m.v < 0).reduce((s, m) => s + m.v, 0));
    return { id: a.id, name: a.name, currency: a.currency || 'UAH', group: groupOf(a), start, inc, out, end: fin, ops: inP.map((m) => ({ ...m.op, part: m.v })) };
  }).filter((x) => Math.abs(x.start) > 0.004 || Math.abs(x.end) > 0.004 || x.inc || x.out);
  const groups = GROUPS.map(([k, name]) => {
    const list = rows.filter((x) => x.group === k).sort((x, y) => y.end - x.end || x.name.localeCompare(y.name));
    const uah = k !== 'fx';
    const total = uah ? ['start', 'inc', 'out', 'end'].reduce((t, f) => ({ ...t, [f]: r2(list.reduce((s, x) => s + x[f], 0)) }), {}) : null;
    return { key: k, name, list, total };
  }).filter((g) => g.list.length);
  // итог по гривне: карты, наличные, конверты и долги (переводы между ними дают одинаковый приход и расход)
  const home = rows.filter((x) => x.group !== 'fx');
  const total = ['start', 'inc', 'out', 'end'].reduce((t, f) => ({ ...t, [f]: r2(home.reduce((s, x) => s + x[f], 0)) }), {});
  return { groups, total, from: period.from, to: end };
}

// ДДС по месяцам: поступления и выплаты по статьям (категориям), чистый поток, остаток денег на начало и конец месяца
export function dds(raw, months, today = dayKey(new Date())) {
  const { rows, cm } = ledger(raw);
  const name = (id) => cm.get(id)?.name || _t('Без категории');
  const a = months[0].from, z = months.at(-1).to;
  const inR = rows.filter((x) => x.day >= a && x.day <= z);
  const idx = (d) => months.findIndex((m) => d >= m.from && d <= m.to);
  const block = (type, extra) => {
    const m = new Map();
    for (const x of inR.filter((r) => r.type === type)) {
      if (!m.has(x.cat)) m.set(x.cat, { id: x.cat, name: name(x.cat), values: months.map(() => 0), ops: months.map(() => []) });
      const e = m.get(x.cat), i = idx(x.day);
      e.values[i] = r2(e.values[i] + x.amount); e.ops[i].push({ ...x.op, part: x.amount });
    }
    const list = [...m.values()].map((e) => ({ ...e, total: r2(e.values.reduce((s, v) => s + v, 0)) })).sort((x, y) => y.total - x.total);
    if (extra) {
      const ex = inR.filter((r) => r.type === extra.type);
      if (ex.length) {
        const values = months.map(() => 0), ops = months.map(() => []);
        for (const x of ex) { const i = idx(x.day); values[i] = r2(values[i] + x.amount); ops[i].push({ ...x.op, part: x.amount }); }
        list.push({ id: extra.type, name: extra.name, values, ops, total: r2(values.reduce((s, v) => s + v, 0)), debt: true });
      }
    }
    const values = months.map((_, i) => r2(list.reduce((s, e) => s + e.values[i], 0)));
    return { list, values, total: r2(values.reduce((s, v) => s + v, 0)) };
  };
  const inflow = block('inc', { type: 'taken', name: _t('Взято в долг') });
  const outflow = block('exp', { type: 'paid', name: _t('Возврат долгов') });
  const net = months.map((_, i) => r2(inflow.values[i] - outflow.values[i]));
  // деньги на гривневых счетах (без долгов) на конец каждого месяца
  const am = new Map(raw.accounts.map((x) => [x.id, x]));
  const bal = new Map(raw.balances.map((b) => [b.id, Number(b.balance)]));
  const mine = (id) => { const x = am.get(id); return x && !x.is_foreign && !x.is_debt; };
  const now = raw.accounts.filter((x) => mine(x.id)).reduce((s, x) => s + (bal.get(x.id) ?? 0), 0);
  const mv = moves(raw).filter((m) => mine(m.acc));
  const at = (d) => r2(now - mv.filter((m) => m.day > d).reduce((s, m) => s + m.v, 0));
  const opening = months.map((m) => at(addDays(m.from, -1)));
  const closing = months.map((m) => at(m.to < today ? m.to : today));
  return { months, inflow, outflow, net, netTotal: r2(net.reduce((s, v) => s + v, 0)), opening, closing };
}

// Сводная: строки — категории, счета или магазины; колонки — месяцы; что считаем — расходы или доходы
export const PIVOT_ROWS = [['cat', _t('Категории')], ['acc', _t('Счета')], ['shop', _t('Магазины')]];
export const PIVOT_WHAT = [['exp', _t('Расходы')], ['inc', _t('Доходы')]];
export function pivot(raw, months, what = 'exp', by = 'cat', limit = 0) {
  const { rows, cm, am } = ledger(raw);
  const a = months[0].from, z = months.at(-1).to;
  const list = rows.filter((x) => x.type === what && x.day >= a && x.day <= z);
  const shop = (o) => (o.note || '').replace(/^скасування\.\s*/i, '').trim() || _t('Без названия');
  const keyOf = (x) => (by === 'cat' ? x.cat : by === 'acc' ? x.op.account_id : shop(x.op));
  const nameOf = (k) => (by === 'cat' ? cm.get(k)?.name || 'Без категории' : by === 'acc' ? am.get(k)?.name || 'Без счёта' : k);
  const m = new Map();
  for (const x of list) {
    const k = keyOf(x), i = months.findIndex((mm) => x.day >= mm.from && x.day <= mm.to);
    if (!m.has(k)) m.set(k, { key: k, name: nameOf(k), icon: by === 'cat' ? cm.get(k)?.icon || 'tag' : by === 'acc' ? 'wallet' : 'cart', values: months.map(() => 0), ops: months.map(() => []) });
    const e = m.get(k);
    e.values[i] = r2(e.values[i] + x.amount); e.ops[i].push({ ...x.op, part: x.amount });
  }
  let out = [...m.values()].map((e) => ({ ...e, total: r2(e.values.reduce((s, v) => s + v, 0)) })).filter((e) => Math.abs(e.total) > 0.004).sort((x, y) => y.total - x.total);
  if (limit && out.length > limit) {
    const rest = out.slice(limit - 1);
    const values = months.map((_, i) => r2(rest.reduce((s, e) => s + e.values[i], 0)));
    out = [...out.slice(0, limit - 1), { key: 'rest', name: _t('Остальное ({a})', { a: rest.length }), icon: 'tag', values, ops: months.map((_, i) => rest.flatMap((e) => e.ops[i])), total: r2(values.reduce((s, v) => s + v, 0)), rest: true }];
  }
  const totals = months.map((_, i) => r2(out.reduce((s, e) => s + e.values[i], 0)));
  const grand = r2(totals.reduce((s, v) => s + v, 0));
  const max = Math.max(0, ...out.flatMap((e) => e.values));
  const avg = (e) => r2(e.total / months.length);
  return { months, rows: out.map((e) => ({ ...e, share: grand > 0 ? Math.round((e.total / grand) * 100) : 0, avg: avg(e) })), totals, grand, max };
}

export { isCorr };
