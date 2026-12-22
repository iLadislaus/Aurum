// Плановые платежи: следующий срок, просрочка и поиск уже прошедшей оплаты среди операций
const DAY = 86400000;
const utc = (s) => Date.parse(s + 'T00:00:00Z');
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const gap = (a, b) => Math.round((utc(b) - utc(a)) / DAY);

// срок через n периодов; 31-е число в коротком месяце становится последним днём
export function addPeriods(date, period, n = 1) {
  if (period === 'week') return iso(utc(date) + 7 * n * DAY);
  const [y, m, d] = date.split('-').map(Number);
  const k = m - 1 + (period === 'year' ? 12 * n : n);
  return iso(Date.UTC(y, k, Math.min(d, new Date(Date.UTC(y, k + 1, 0)).getUTCDate())));
}

// старый неоплаченный срок заменяется последним наступившим: висит не больше одной просрочки
export function currentDue(date, period, today) {
  let due = date;
  for (let n = 1; addPeriods(date, period, n) <= today; n++) due = addPeriods(date, period, n);
  return due;
}

// после «Оплачено»: следующий срок, который ещё не прошёл
export function nextDue(date, period, today) {
  let n = 1;
  while (addPeriods(date, period, n) < today) n++;
  return addPeriods(date, period, n);
}

// «Тенет» и «TENET» — одно и то же
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e', ю: 'yu', я: 'ya', ь: '', ъ: '' };
const norm = (s) => (s || '').toLowerCase().replace(/[а-яёєіїґ]/g, (c) => LAT[c] ?? c).replace(/[^a-z0-9]+/g, ' ').trim();

// вторые названия хранятся в поле pattern через запятую
export const aliasesOf = (name, pattern) => (pattern || '').split(',').map((s) => s.trim()).filter((s) => s && norm(s) !== norm(name));

// 2 — совпало название и сумма близка (±25%), 1 — совпало второе название и почти точная сумма (±3%), 0 — не то
function score(p, t) {
  const note = ' ' + norm(t.note) + ' ';
  const has = (s) => norm(s).length > 2 && note.includes(' ' + norm(s) + ' ');
  const diff = Math.abs(Number(t.amount) - p.amount);
  if (has(p.name)) return diff <= p.amount * 0.25 ? 2 : 0;
  return p.aliases.some(has) && diff <= Math.max(10, p.amount * 0.03) ? 1 : 0;
}

// items: { id, name, aliases, amount, period, due }; ops: расходы { id, date: 'гггг-мм-дд', note, amount }
// одна операция закрывает только один платёж
export function findPaid(items, ops) {
  const used = new Set(), paid = new Map();
  for (const want of [2, 1]) {
    for (const p of items) {
      if (paid.has(p.id)) continue;
      const [before, after] = p.period === 'week' ? [2, 3] : [7, 10];
      const hit = ops.find((t) => !used.has(t.id) && gap(p.due, t.date) >= -before && gap(p.due, t.date) <= after && score(p, t) === want);
      if (hit) { used.add(hit.id); paid.set(p.id, hit.id); }
    }
  }
  return paid;
}
