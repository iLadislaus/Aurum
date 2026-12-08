// Расчёты финансового отчёта: чистые функции без базы и экрана (их же берёт выгрузка в Excel)
import { _t, lang, MONTHS_SHORT, MONTHS_CAP, MONTHS_GEN, DAYS_SHORT } from './i18n.js';
export const MON = lang !== 'ru' ? MONTHS_SHORT.map((x) => x[0].toUpperCase() + x.slice(1)) : ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
export const FULL = lang !== 'ru' ? MONTHS_CAP : ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const WEEK = lang !== 'ru' ? DAYS_SHORT : ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const dayFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' });
export const dayKey = (d) => dayFmt.format(new Date(d));
const utc = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const key = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (k, n) => key(utc(k) + n * 86400000);
export const daysIn = (a, b) => Math.round((utc(b) - utc(a)) / 86400000) + 1;
// месяц = год*12 + индекс
export const ymOf = (k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
export const ymStart = (v) => key(Date.UTC(Math.floor(v / 12), v % 12, 1));
export const ymEnd = (v) => key(Date.UTC(Math.floor(v / 12), (v % 12) + 1, 0));
export const ruDate = (k) => `${k.slice(8, 10)}.${k.slice(5, 7)}.${k.slice(0, 4)}`;
const r2 = (v) => Math.round(v * 100) / 100;
const sum = (l, f = (x) => x) => r2(l.reduce((s, x) => s + f(x), 0));
const pctOf = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);
const change = (now, was) => (was > 0 ? Math.round(((now - was) / was) * 100) : null);
const isCorr = (name) => /balanc|corect|correct|корректир|коригув/i.test(name || '');

// период: kind 'm' (v = месяц), 'q' (v = год*4 + квартал), 'y' (v = год), 'r' (from, to)
export function periodOf(kind, v, from, to) {
  if (kind === 'm') return { kind, v, from: ymStart(v), to: ymEnd(v), label: `${FULL[v % 12]} ${Math.floor(v / 12)}` };
  if (kind === 'q') return { kind, v, from: ymStart(Math.floor(v / 4) * 12 + (v % 4) * 3), to: ymEnd(Math.floor(v / 4) * 12 + (v % 4) * 3 + 2), label: _t('{a} квартал {b}', { a: (v % 4) + 1, b: Math.floor(v / 4) }) };
  if (kind === 'y') return { kind, v, from: `${v}-01-01`, to: `${v}-12-31`, label: `${v} год` };
  const [a, b] = from <= to ? [from, to] : [to, from];
  return { kind: 'r', from: a, to: b, label: `${ruDate(a)} – ${ruDate(b)}` };
}

// Предыдущий период той же длины; незаконченный сравниваем с таким же числом первых дней прошлого
function prevOf(p, today) {
  let q;
  if (p.kind === 'r') { const n = daysIn(p.from, p.to); q = { from: addDays(p.from, -n), to: addDays(p.from, -1) }; }
  else q = periodOf(p.kind, p.v - 1);
  if (today >= p.from && today < p.to) { const t = addDays(q.from, daysIn(p.from, today) - 1); if (t < q.to) q = { ...q, to: t }; }
  return q;
}

// Возвраты: каждый привязываем к списанию, которое он отменяет (тот же счёт и название, до полугода назад).
// Тратой считается только то, что не вернулось; такая трата остаётся в дне и категориях самого списания.
// Возврат без найденной покупки в расходы и доходы не идёт
const shopKey = (s) => (s || '').trim().replace(/^(скасування\.|повернення платежу|возврат\.?|платіж)\s*/i, '').trim().toLowerCase();
// какие покупки подходят возврату: раньше него, не старше полугода, и сумма в них ещё помещается
const fits = (list, r, back) => {
  const t = new Date(r.date).getTime(), amount = Number(r.amount);
  const left = (e) => Number(e.amount) - (back.get(e.id) ?? 0);
  // сначала списание ровно на эту сумму, иначе самое позднее, из которого она помещается
  return list.filter((e) => { const d = t - new Date(e.date).getTime(); return d >= -120000 && d <= 180 * 86400000 && left(e) + 0.005 >= amount; })
    .sort((a, b) => (Math.abs(left(b) - amount) < 0.005) - (Math.abs(left(a) - amount) < 0.005) || new Date(b.date) - new Date(a.date));
};
const grouped = (ops, key) => {
  const m = new Map();
  for (const o of ops) {
    if (o.action !== 'EXPENSE' || !shopKey(o.note)) continue;
    const k = key(o);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(o);
  }
  return m;
};
// магазин, выбранный вручную: карта может быть другой, валюта та же
const shopIn = (currency, shop) => (currency ?? '') + '|' + shopKey(shop);

export function linkReturns(ops) {
  const own = grouped(ops, (o) => o.account_id + '|' + shopKey(o.note));
  const any = grouped(ops, (o) => shopIn(o.currency, o.note));
  const back = new Map(), linked = new Map();
  // сначала возвраты, которые находят покупку сами, затем те, где магазин указан вручную
  const rets = ops.filter((o) => o.action === 'RETURN').sort((a, b) => !!a.return_shop - !!b.return_shop || new Date(a.date) - new Date(b.date));
  for (const r of rets) {
    const list = r.return_shop ? any.get(shopIn(r.currency, r.return_shop)) : own.get(r.account_id + '|' + shopKey(r.note));
    const e = fits(list ?? [], r, back)[0];
    if (e) { back.set(e.id, r2((back.get(e.id) ?? 0) + Number(r.amount))); linked.set(r.id, e); }
  }
  return { back, linked };
}

// Список магазинов для возврата: у каждого покупка, из которой он вычтется (или null, если сумма не помещается)
export function returnChoices(ops, id) {
  const r = ops.find((o) => o.id === id);
  if (!r) return [];
  const { back } = linkReturns(ops.filter((o) => o.id !== id));
  const t = new Date(r.date).getTime();
  const recent = ops.filter((o) => { const d = t - new Date(o.date).getTime(); return d >= -120000 && d <= 180 * 86400000 && (o.currency ?? '') === (r.currency ?? ''); });
  const exact = (x) => !!x.buy && Math.abs(Number(x.buy.amount) - (back.get(x.buy.id) ?? 0) - Number(r.amount)) < 0.005;
  return [...grouped(recent, (o) => shopKey(o.note)).values()]
    .map((list) => {
      const last = list.reduce((a, b) => (new Date(b.date) > new Date(a.date) ? b : a));
      return { shop: last.note.trim(), name: last.note.trim().split('\n')[0], buy: fits(list, r, back)[0] ?? null, last: last.date };
    })
    .sort((a, b) => !!b.buy - !!a.buy || exact(b) - exact(a) || new Date(b.buy?.date ?? b.last) - new Date(a.buy?.date ?? a.last));
}

export const GEN = lang !== 'ru' ? MONTHS_GEN : ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
// «за октябрь», «за 1–26 октября», «за 1 июля – 26 августа»: чтобы было видно, с чем сравниваем
export function spanLabel(a, b, today) {
  const va = ymOf(a), vb = ymOf(b), d = (k) => Number(k.slice(8, 10));
  const ya = Math.floor(va / 12), yb = Math.floor(vb / 12), now = Number(today.slice(0, 4));
  const yr = (y) => (y === now ? '' : ` ${y}`);
  const whole = a === ymStart(va) && b === ymEnd(vb);
  if (whole && va === vb) return _t('за {a}{b}', { a: FULL[va % 12].toLowerCase(), b: yr(ya) });
  if (whole && va % 12 === 0 && vb === va + 11) return _t('за {a} год', { a: ya });
  if (whole && va % 3 === 0 && vb === va + 2) return _t('за {a} квартал{b}', { a: (va % 12) / 3 + 1, b: yr(ya) });
  if (a === b) return _t('за {a} {b}{c}', { a: d(a), b: GEN[va % 12], c: yr(ya) });
  if (va === vb) return _t('за {a}–{b} {c}{d}', { a: d(a), b: d(b), c: GEN[va % 12], d: yr(ya) });
  return `за ${d(a)} ${GEN[va % 12]}${ya === yb ? '' : ' ' + ya} – ${d(b)} ${GEN[vb % 12]}${yr(yb)}`;
}

// Строки учёта: по одной на категорию (разделённые операции раскладываются на части)
export function ledger(raw) {
  const cm = new Map(raw.cats.map((c) => [c.id, c]));
  const am = new Map(raw.accounts.map((a) => [a.id, a]));
  const parts = new Map();
  for (const s of raw.splits) { if (!parts.has(s.transaction_id)) parts.set(s.transaction_id, []); parts.get(s.transaction_id).push(s); }
  const { back, linked } = linkReturns(raw.ops);
  const rows = [];
  for (const o of raw.ops) {
    if (linked.has(o.id)) continue; // уже вычтен из своего списания
    const day = dayKey(o.date);
    const src = am.get(o.account_id ?? o.from_account_id);
    if (src?.is_foreign) continue; // отчёт в гривнах: валютные счета отдельно, в «Счетах»
    let list = parts.get(o.id) ?? [{ category_id: o.category_id, amount: o.amount }];
    const returned = back.get(o.id) ?? 0;
    if (returned) {
      const net = r2(Number(o.amount) - returned);
      if (net <= 0.005) continue; // вернули всё: траты не было
      // разделённую операцию уменьшаем по всем частям пропорционально, копейки уходят в последнюю
      let rest = net;
      list = list.map((x, i) => { const v = i === list.length - 1 ? rest : r2((Number(x.amount) * net) / Number(o.amount)); rest = r2(rest - v); return { ...x, amount: v }; });
    }
    for (const x of list) {
      const c = cm.get(x.category_id);
      if (isCorr(c?.name)) continue;
      const amount = Number(x.amount);
      const base = { op: returned ? { ...o, returned } : o, day, cat: x.category_id ?? 0, amount };
      if (c?.is_debt) {
        // долги не доход и не расход, показываются отдельной строкой
        if (c.type === 'EXPENSE' && (o.action === 'EXPENSE' || o.action === 'TRANSFER')) rows.push({ ...base, type: 'paid' });
        else if (c.type === 'INCOME' && (o.action === 'INCOME' || o.action === 'TRANSFER')) rows.push({ ...base, type: 'taken' });
      } else if (o.action === 'EXPENSE') rows.push({ ...base, type: 'exp' });
      else if (o.action === 'INCOME') rows.push({ ...base, type: 'inc' });
    }
  }
  return { rows, cm, am, back, linked };
}

// Траты месяца по категориям, как в отчёте: Map категория → сумма. Их же берут «Бюджет» и Главная
export function monthSpend(raw, ym) {
  const m = new Map();
  for (const x of ledger(raw).rows) if (x.type === 'exp' && ymOf(x.day) === ym) m.set(x.cat, r2((m.get(x.cat) ?? 0) + x.amount));
  return m;
}

const within = (rows, a, b) => rows.filter((x) => x.day >= a && x.day <= b);
const totals = (rows) => ({
  inc: sum(rows.filter((x) => x.type === 'inc'), (x) => x.amount),
  exp: sum(rows.filter((x) => x.type === 'exp'), (x) => x.amount),
  paid: sum(rows.filter((x) => x.type === 'paid'), (x) => x.amount),
  taken: sum(rows.filter((x) => x.type === 'taken'), (x) => x.amount)
});
const group = (rows, f) => { const m = new Map(); for (const x of rows) { const k = f(x); m.set(k, r2((m.get(k) ?? 0) + x.amount)); } return m; };

export function buildReport(raw, period, now = new Date()) {
  const today = dayKey(now);
  const { rows, cm, am, back, linked } = ledger(raw);
  const first = raw.ops.reduce((m, o) => { const d = dayKey(o.date); return d < m ? d : m; }, today);
  const cur = within(rows, period.from, period.to);
  const t = totals(cur);
  const pq = prevOf(period, today);
  // сравнение честное только если за прошлый период есть вся история
  const comparable = pq.from >= addDays(first, -4);
  const pr = comparable ? within(rows, pq.from, pq.to) : [];
  const pt = totals(pr);
  const lastDay = period.to < today ? period.to : today;
  const firstDay = period.from > first ? period.from : first;
  const elapsed = lastDay >= firstDay ? daysIn(firstDay, lastDay) : 0;

  const prevLabel = comparable ? spanLabel(pq.from, pq.to, today) : null;
  const saldo = r2(t.inc - t.exp);
  const rate = t.inc > 0 ? Math.round((saldo / t.inc) * 100) : null;

  // категории расходов
  const catName = (id) => cm.get(id)?.name || 'Без категории';
  const exp = cur.filter((x) => x.type === 'exp');
  const byCat = group(exp, (x) => x.cat), prevCat = group(pr.filter((x) => x.type === 'exp'), (x) => x.cat);
  const cats = [...byCat].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({
    id, name: catName(id), icon: cm.get(id)?.icon || 'tag', value: v, share: pctOf(v, t.exp),
    prev: comparable ? prevCat.get(id) ?? 0 : null, change: comparable ? change(v, prevCat.get(id) ?? 0) : null,
    mand: !!cm.get(id)?.is_mandatory,
    ops: exp.filter((x) => x.cat === id).sort((a, b) => (a.op.date < b.op.date ? 1 : -1)).map((x) => ({ ...x.op, part: x.amount }))
  }));
  const mand = sum(cats.filter((c) => c.mand), (c) => c.value), opt = sum(cats.filter((c) => !c.mand), (c) => c.value);

  // магазины и крупные траты (по операциям целиком)
  const seen = new Map();
  for (const x of exp) { const e = seen.get(x.op.id) ?? { op: x.op, value: 0 }; e.value = r2(e.value + x.amount); seen.set(x.op.id, e); }
  const shop = new Map();
  for (const e of seen.values()) {
    const n = (e.op.note || '').replace(/^скасування\.\s*/i, '').trim();
    if (!n) continue;
    const s = shop.get(n) ?? { name: n, value: 0, count: 0 };
    s.value = r2(s.value + e.value); if (e.value > 0) s.count++; shop.set(n, s);
  }
  const merchants = [...shop.values()].filter((s) => s.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
  const top = [...seen.values()].filter((e) => e.value > 0).sort((a, b) => b.value - a.value).slice(0, 10).map((e) => ({ ...e.op, part: e.value }));
  const big = top.slice(0, 5);
  // траты прошлого периода, которых в этом нет: чтобы сравнение по категориям сходилось
  const gone = [...prevCat].filter(([id, v]) => v > 0 && !(byCat.get(id) > 0)).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, name: catName(id), prev: v }));

  // доходы
  const inc = cur.filter((x) => x.type === 'inc');
  const grpName = (id) => { const n = catName(id); return /^advance|аванс/i.test(n) ? 'Аванс' : /^salary|зарплат/i.test(n) ? 'Зарплата' : 'Другое'; };
  const sources = ['Аванс', 'Зарплата', 'Другое'].map((g) => ({ name: _t(g), value: sum(inc.filter((x) => grpName(x.cat) === g), (x) => x.amount) })).filter((s) => s.value > 0);
  const incCats = [...group(inc, (x) => x.cat)].sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, name: catName(id), value: v, share: pctOf(v, t.inc) }));

  // динамика по месяцам: до 12 месяцев, заканчивая концом периода
  const endYm = ymOf(lastDay >= first ? lastDay : today);
  const months = [];
  for (let v = Math.max(ymOf(first), endYm - 11); v <= endYm; v++) {
    const m = totals(within(rows, ymStart(v), ymEnd(v)));
    months.push({ ym: v, label: `${MON[v % 12]} ${String(Math.floor(v / 12)).slice(2)}`, inc: m.inc, exp: m.exp, saldo: r2(m.inc - m.exp) });
  }
  // доходы по месяцам в разрезе категорий: четыре крупнейшие и «Прочее»
  const incAll = rows.filter((x) => x.type === 'inc' && months.length && x.day >= ymStart(months[0].ym) && x.day <= ymEnd(months.at(-1).ym));
  const lead = [...group(incAll, (x) => x.cat)].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => id);
  const byMonth = (f) => months.map((m) => sum(incAll.filter((x) => ymOf(x.day) === m.ym && f(x.cat)), (x) => x.amount));
  const incMonths = [...lead.map((id) => ({ name: catName(id), values: byMonth((c) => c === id) })), { name: 'Прочее', values: byMonth((c) => !lead.includes(c)) }].filter((s) => s.values.some((v) => v));
  const incOps = inc.map((x) => ({ day: x.day, note: x.op.note || '', cat: catName(x.cat), amount: x.amount })).sort((a, b) => (a.day < b.day ? -1 : 1));
  const dayMap = group(exp, (x) => x.day);
  const days = [];
  if (elapsed) for (let d = firstDay; d <= lastDay; d = addDays(d, 1)) days.push({ day: d, value: dayMap.get(d) ?? 0 });
  const topDay = days.reduce((m, d) => (d.value > (m?.value ?? 0) ? d : m), null);
  const wd = WEEK.map((name) => ({ name, total: 0, n: 0 }));
  for (const d of days) { const i = (new Date(utc(d.day)).getUTCDay() + 6) % 7; wd[i].total += d.value; wd[i].n++; }
  const weekdays = wd.map((w) => ({ name: w.name, value: w.n ? r2(w.total / w.n) : 0 }));

  // план и факт: планы всех месяцев, которые задевает период
  const a = ymOf(period.from), z = ymOf(period.to);
  // факт сравнивается с планом только за те месяцы, где план категории задан: иначе год давал бы план за 1–2 месяца против факта за 12.
  // траты в месяцах без плана идут во «вне плана»
  const plans = new Map(), pm = new Map(), planMonths = new Set();
  for (const b of raw.budgets) {
    const v = ymOf(b.month), c = cm.get(b.category_id), amt = Number(b.amount);
    if (v < a || v > z || !c || c.is_debt || c.type !== 'EXPENSE' || !(amt > 0)) continue;
    plans.set(b.category_id, r2((plans.get(b.category_id) ?? 0) + amt));
    if (!pm.has(b.category_id)) pm.set(b.category_id, new Set());
    pm.get(b.category_id).add(v); planMonths.add(v);
  }
  const inPlan = new Map(), outPlan = new Map();
  for (const x of exp) {
    const t = pm.get(x.cat)?.has(ymOf(x.day)) ? inPlan : outPlan;
    t.set(x.cat, (t.get(x.cat) ?? 0) + x.amount);
  }
  const planRows = [...new Set([...plans.keys(), ...cats.map((c) => c.id)])].map((id) => {
    const plan = plans.get(id) ?? 0, fact = r2(Math.max(0, plan ? inPlan.get(id) ?? 0 : byCat.get(id) ?? 0));
    const extra = plan ? r2(Math.max(0, outPlan.get(id) ?? 0)) : 0;
    return { id, name: catName(id), plan, fact, extra, months: pm.get(id)?.size ?? 0, left: r2(plan - fact), used: pctOf(fact, plan) };
  }).filter((p) => p.plan > 0 || p.fact > 0 || p.extra > 0).sort((x, y) => y.plan - x.plan || y.fact - x.fact);
  const planned = planRows.filter((p) => p.plan > 0);
  const plan = {
    rows: planRows, any: planned.length > 0,
    total: sum(planned, (p) => p.plan), fact: sum(planned, (p) => p.fact),
    saved: sum(planned.filter((p) => p.left > 0), (p) => p.left),
    over: sum(planned.filter((p) => p.left < 0), (p) => -p.left),
    off: r2(sum(planRows.filter((p) => !p.plan), (p) => p.fact) + sum(planned, (p) => p.extra)),
    planMonths: planMonths.size, span: z - a + 1
  };

  // счета: остатки на сегодня
  const bal = new Map(raw.balances.map((b) => [b.id, Number(b.balance)]));
  const acc = raw.accounts.map((x) => ({ ...x, balance: bal.get(x.id) ?? 0 }));
  const home = acc.filter((x) => !x.is_foreign);
  const homeTotal = sum(home, (x) => x.balance);
  const cardsCash = sum(home.filter((x) => x.is_monobank || x.block === 'card'), (x) => x.balance);
  const envs = sum(home.filter((x) => x.block === 'env' && !x.is_monobank), (x) => x.balance);
  const rates = raw.rates ?? {};
  const foreign = acc.filter((x) => x.is_foreign && !x.is_debt && Math.abs(x.balance) > 0.004)
    .map((x) => ({ name: x.name, currency: x.currency, balance: x.balance, uah: rates[x.currency] ? r2(x.balance * rates[x.currency]) : null }));
  const debts = acc.filter((x) => x.is_debt && x.balance < -0.004)
    .map((x) => ({ name: x.name, currency: x.currency, amount: -x.balance, uah: x.currency === 'UAH' ? -x.balance : rates[x.currency] ? r2(-x.balance * rates[x.currency]) : null }));
  const list = home.filter((x) => Math.abs(x.balance) > 0.004).sort((x, y) => y.balance - x.balance).map((x) => ({ name: x.name, balance: x.balance }));

  // валютные сбережения: отдельно от гривны, в доходы и расходы не входят
  const SYMS = [...new Set(foreign.map((x) => x.currency))];
  const known = foreign.every((x) => x.uah != null);
  const savingsUah = known ? sum(foreign, (x) => x.uah) : null;
  const savings = foreign.length ? {
    list: foreign, uah: savingsUah,
    byCurrency: SYMS.map((c) => ({ currency: c, balance: sum(foreign.filter((x) => x.currency === c), (x) => x.balance) })),
    all: known ? r2(homeTotal + savingsUah) : null,
    share: known && homeTotal + savingsUah > 0 ? Math.max(0, Math.min(100, Math.round((savingsUah / (homeTotal + savingsUah)) * 100))) : null
  } : null;

  // остаток гривневых счетов на конец каждого месяца: от сегодняшнего остатка отматываем движения назад
  const flows = raw.ops.map((o) => {
    const mine = (id) => id != null && am.has(id) && !am.get(id).is_foreign;
    let v = 0;
    if ((o.action === 'INCOME' || o.action === 'RETURN') && mine(o.account_id)) v = o.amount;
    else if (o.action === 'EXPENSE' && mine(o.account_id)) v = -o.amount;
    else if (o.action === 'TRANSFER') v = (mine(o.to_account_id) ? Number(o.to_amount ?? o.amount) : 0) - (mine(o.from_account_id) ? o.amount : 0);
    return { day: dayKey(o.date), v };
  });
  const capital = months.map((m) => ({ label: m.label, value: r2(homeTotal - sum(flows.filter((f) => f.day > ymEnd(m.ym)), (f) => f.v)) }));

  // обычный расход: среднее за последние полные месяцы (до трёх)
  const nowYm = ymOf(today);
  const full = [];
  for (let v = nowYm - 1; v >= ymOf(first) && full.length < 3; v--) if (ymStart(v) >= addDays(first, -4)) full.push(totals(within(rows, ymStart(v), ymEnd(v))).exp);
  const since = first > addDays(today, -89) ? first : addDays(today, -89);
  const perDayUsual = sum(within(rows, since, today).filter((x) => x.type === 'exp'), (x) => x.amount) / daysIn(since, today);
  const avgMonth = full.length ? r2(sum(full) / full.length) : r2(perDayUsual * 30);

  // финансовое здоровье: три части, формула показана на экране и в Excel
  const cushion = avgMonth > 0 ? Math.max(0, homeTotal) / avgMonth : null;
  const debtKnown = debts.every((d) => d.uah != null);
  const debtUah = sum(debts, (d) => d.uah ?? 0);
  const parts = [];
  const clamp = (v) => Math.max(0, Math.min(1, v));
  if (cushion != null) parts.push({ name: _t('Запас без дохода'), text: _t('{a} мес', { a: cushion.toFixed(1).replace('.', ',') }), max: 40, got: clamp(cushion / 6) * 40, rule: _t('деньги на гривневых счетах ÷ средний расход за месяц; 6 месяцев = 40 баллов') });
  if (rate != null) parts.push({ name: _t('Сбережения'), text: `${rate}%`, max: 35, got: clamp(rate / 20) * 35, rule: _t('(доходы − расходы) ÷ доходы за период; 20% и выше = 35 баллов') });
  if (debtKnown) parts.push({ name: 'Долги', text: debtUah ? `≈ ${Math.round(debtUah).toLocaleString('ru-RU')} ₴` : 'нет', max: 25, got: debtUah ? clamp(1 - debtUah / Math.max(1, homeTotal)) * 25 : 25, rule: '25 баллов без долгов; чем больше долг относительно денег, тем меньше' });
  const maxSum = sum(parts, (p) => p.max);
  const health = { parts: parts.map((p) => ({ ...p, got: Math.round(p.got) })), score: maxSum ? Math.round((parts.reduce((s, p) => s + p.got, 0) / maxSum) * 100) : null };

  // прогноз: только для периода, который идёт сейчас
  let forecast = null;
  if (today >= period.from && today < period.to && elapsed) {
    const left = daysIn(today, period.to) - 1;
    const total = r2(t.exp + perDayUsual * left);
    forecast = { left, total, rest: r2(t.inc - total), perDay: left ? r2(Math.max(0, t.inc - t.exp) / left) : null, usual: r2(perDayUsual) };
  }
  const upcoming = raw.recurring.map((p) => ({ name: p.name, amount: Number(p.amount), date: p.next_date }))
    .filter((p) => p.date >= today && p.date <= addDays(today, 30)).sort((x, y) => (x.date < y.date ? -1 : 1));

  // выводы
  const money = (v) => Math.round(v).toLocaleString('ru-RU') + ' ₴';
  const notes = [];
  if (comparable && pt.exp > 0) { const c = change(t.exp, pt.exp); notes.push({ tone: c > 0 ? 'bad' : 'good', text: c === 0 ? `Расходы как ${prevLabel}` : `Расходы на ${Math.abs(c)}% ${c > 0 ? 'выше' : 'ниже'}, чем ${prevLabel}` }); }
  if (comparable) cats.map((c) => ({ ...c, diff: c.value - c.prev })).filter((c) => c.diff > Math.max(300, t.exp * 0.03)).sort((x, y) => y.diff - x.diff).slice(0, 3)
    .forEach((c) => notes.push({ tone: 'bad', text: `${c.name}: на ${money(c.diff)} больше, чем ${prevLabel}` }));
  if (comparable) cats.map((c) => ({ ...c, diff: c.prev - c.value })).filter((c) => c.diff > Math.max(300, t.exp * 0.03)).sort((x, y) => y.diff - x.diff).slice(0, 2)
    .forEach((c) => notes.push({ tone: 'good', text: _t('{a}: на {b} меньше, чем {c}', { a: c.name, b: money(c.diff), c: prevLabel }) }));
  if (plan.over > 0) notes.push({ tone: 'bad', text: _t('Перерасход плана {a}: {b}', { a: money(plan.over), b: planned.filter((p) => p.left < 0).sort((x, y) => x.left - y.left).slice(0, 3).map((p) => p.name).join(', ') }) });
  if (plan.any && plan.off > 0) notes.push({ tone: 'warn', text: `Траты вне плана: ${money(plan.off)}` });
  const un = sum(cats.filter((c) => !c.id || /^(uncategorized|без категор)/i.test(c.name)), (c) => c.value);
  if (un > 0) notes.push({ tone: 'warn', text: _t('Без категории {a}: разбери их, чтобы отчёт был точнее', { a: money(un) }) });
  if (opt > 0 && t.exp > 0) notes.push({ tone: 'warn', text: _t('Необязательные траты {a}%: сокращение на пятую часть сберегло бы {b}', { a: pctOf(opt, t.exp), b: money(opt * 0.2) }) });
  if (topDay) notes.push({ tone: 'info', text: _t('Самый дорогой день {a}: {b}', { a: ruDate(topDay.day), b: money(topDay.value) }) });
  if (upcoming.length) notes.push({ tone: 'info', text: `Платежи за 30 дней: ${upcoming.length} на ${money(sum(upcoming, (p) => p.amount))}` });

  const ops = raw.ops.filter((o) => { const d = dayKey(o.date); return d >= period.from && d <= period.to; }).map((o) => {
    const e = linked.get(o.id);
    const full = back.has(o.id) && back.get(o.id) >= Number(o.amount) - 0.005;
    return { ...o, full, memo: e ? `вычтен из списания от ${ruDate(dayKey(e.date))}` : back.has(o.id) ? `возвращено ${back.get(o.id).toLocaleString('ru-RU')} ₴` : '' };
  });

  return {
    period, today, first, partial: period.from < first, empty: !cur.length,
    ...t, saldo, rate, comparable, prevLabel,
    prev: comparable ? { ...pt, saldo: r2(pt.inc - pt.exp), from: pq.from, to: pq.to } : null,
    expChange: comparable ? change(t.exp, pt.exp) : null, incChange: comparable ? change(t.inc, pt.inc) : null,
    avgDay: elapsed ? r2(t.exp / elapsed) : 0,
    savings, cats, mand, opt, merchants, big, top, gone, sources, incCats, incMonths, incOps, months, days, topDay, weekdays, plan,
    accounts: { homeTotal, cardsCash, envs, list, foreign, debts, debtUah, debtKnown }, capital,
    health, forecast, upcoming, notes, ops
  };
}
