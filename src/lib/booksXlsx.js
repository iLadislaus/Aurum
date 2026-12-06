// Выгрузка учётных отчётов в Excel: ОСВ, ДДС, сводная и план-факт — каждый на своём листе
import { canvas, buildXlsx } from './xlsx.js';
import { ruDate } from './report.js';

const NUM = '#,##0.00;-#,##0.00;"–"';
const C = { ink: '14161C', mute: '7C8191', gold: '8A6414', head: 'F4E6C3', line: 'C99A2E', band: 'FBF8F1', grp: 'F1EADB', tot: 'E9D9AE', green: '2E7D32', red: 'C62828' };

// таблица: title — заголовок листа, head — подписи колонок, rows — { cells, kind: 'group' | 'total' | 'sub' }
function table(name, title, sub, head, rows, widths) {
  const s = canvas(name, widths, null, 22);
  s.put(0, 0, head.length, title, { b: true, sz: 14, color: C.ink });
  s.put(0, 1, head.length, sub, { color: C.mute });
  s.height(0, 28);
  head.forEach((h, c) => s.put(c, 3, 1, h, { b: true, color: '5A4512', fill: C.head, bb: [C.line], align: c ? 'right' : 'left', wrap: true }));
  s.height(3, 30);
  rows.forEach((r, i) => {
    const y = 4 + i;
    const base = r.kind === 'group' ? { b: true, fill: C.grp, color: C.gold } : r.kind === 'total' ? { b: true, fill: C.tot, bt: [C.line] } : r.kind === 'sub' ? { b: true, color: C.ink, bt: ['D8CBA6'] } : i % 2 ? { fill: C.band } : {};
    r.cells.forEach((v, c) => {
      const num = typeof v === 'number';
      s.put(c, y, 1, v, { ...base, ...(num ? { fmt: r.fmt?.[c] ?? NUM, align: 'right' } : { indent: r.kind || c ? 0 : 1 }), ...(r.color?.[c] ? { color: r.color[c] } : {}) });
    });
  });
  s.freeze = 4;
  return s;
}

export function booksFile({ period, osv, dds, pivot, plan, whatName, byName }) {
  const sheets = [];
  const span = `${ruDate(osv.from)} – ${ruDate(osv.to)}`;
  // ОСВ
  const o = [];
  for (const g of osv.groups) {
    o.push({ kind: 'group', cells: [g.name, '', '', '', ''] });
    for (const x of g.list) o.push({ cells: [x.currency !== 'UAH' ? `${x.name}, ${x.currency}` : x.name, x.start, x.inc, -x.out, x.end] });
    if (g.total) o.push({ kind: 'sub', cells: [`Итого: ${g.name.toLowerCase()}`, g.total.start, g.total.inc, -g.total.out, g.total.end] });
  }
  o.push({ kind: 'total', cells: ['Итого в гривне', osv.total.start, osv.total.inc, -osv.total.out, osv.total.end] });
  sheets.push(table('ОСВ', 'Оборотно-сальдовая ведомость по счетам', `${span} · остаток на начало + приход − расход = остаток на конец`, ['Счёт', `Остаток на ${ruDate(osv.from)}`, 'Приход', 'Расход', `Остаток на ${ruDate(osv.to)}`], o, [260, 130, 120, 120, 130]));
  // ДДС
  const m = dds.months.map((x) => x.label);
  const d = [{ kind: 'sub', cells: ['Остаток на начало', ...dds.opening, dds.opening[0]] }];
  d.push({ kind: 'group', cells: ['Поступления', ...dds.inflow.values, dds.inflow.total] });
  for (const e of dds.inflow.list) d.push({ cells: [e.name, ...e.values, e.total] });
  d.push({ kind: 'group', cells: ['Выплаты', ...dds.outflow.values.map((v) => -v), -dds.outflow.total] });
  for (const e of dds.outflow.list) d.push({ cells: [e.name, ...e.values.map((v) => -v), -e.total] });
  d.push({ kind: 'total', cells: ['Чистый денежный поток', ...dds.net, dds.netTotal] });
  d.push({ kind: 'sub', cells: ['Остаток на конец', ...dds.closing, dds.closing.at(-1)] });
  sheets.push(table('ДДС', 'Движение денежных средств', 'по месяцам; остаток — деньги на гривневых счетах и в конвертах', ['Статья', ...m, 'Итого'], d, [240, ...m.map(() => 96), 110]));
  // Сводная
  const p = pivot.rows.map((e) => ({ cells: [e.name, ...e.values, e.total, e.share / 100], fmt: { [m.length + 2]: '0%' } }));
  p.push({ kind: 'total', cells: ['Итого', ...pivot.totals, pivot.grand, 1], fmt: { [m.length + 2]: '0%' } });
  sheets.push(table('Сводная', `Сводная: ${whatName.toLowerCase()} × месяц`, `строки — ${byName.toLowerCase()}`, [byName, ...m, 'Итого', 'Доля'], p, [240, ...m.map(() => 92), 110, 70]));
  // План-факт
  if (plan.rows.length) {
    const f = plan.rows.map((x) => ({ cells: [x.name, x.plan, x.fact, x.left, x.plan ? x.fact / x.plan : ''], fmt: { 4: '0%' }, color: { 3: x.left < 0 ? C.red : C.green } }));
    f.push({ kind: 'total', cells: ['Итого по плану', plan.total, plan.fact, plan.total - plan.fact, plan.total ? plan.fact / plan.total : ''], fmt: { 4: '0%' } });
    sheets.push(table('План-факт', 'План и факт по категориям расходов', period.label, ['Категория', 'План', 'Факт', 'Остаток плана', 'Исполнение'], f, [240, 120, 120, 130, 100]));
  }
  return buildXlsx(sheets);
}
export const booksName = (period) => `Aurum_учёт_${period.label.replace(/\s*–\s*/, '-').replace(/\s+/g, '_')}.xlsx`;
