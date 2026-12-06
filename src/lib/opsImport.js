// Импорт операций из CSV или Excel (.xlsx): чтение файла, угадывание колонок, разбор дат и сумм
import { KIND } from './opsExport.js';

// ---------- чтение файла → { head: [...], rows: [[...]] }
export async function readTable(file) {
  const name = file.name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  const grid = name.endsWith('.xlsx') || (buf[0] === 0x50 && buf[1] === 0x4b) ? await readXlsx(buf) : readCsv(decode(buf));
  const rows = grid.filter((r) => r.some((v) => String(v ?? '').trim() !== ''));
  // строка заголовков — первая, где хотя бы две ячейки похожи на названия колонок; иначе первая строка
  let h = rows.findIndex((r, i) => i < 15 && r.filter((v) => guessField(v)).length >= 2);
  if (h < 0) h = 0;
  const width = Math.max(0, ...rows.map((r) => r.length));
  const pad = (r) => Array.from({ length: width }, (_, i) => r[i] ?? '');
  return { head: pad(rows[h] ?? []).map((v, i) => String(v || `Колонка ${i + 1}`).trim()), rows: rows.slice(h + 1).map(pad) };
}

function decode(buf) {
  const utf = new TextDecoder('utf-8').decode(buf);
  // файлы из старого Excel и банков бывают в windows-1251
  return utf.includes('�') ? new TextDecoder('windows-1251').decode(buf) : utf;
}

export function readCsv(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row); }
  return out;
}

// .xlsx — zip: читаем оглавление, распаковываем нужные части встроенным в браузер inflate
async function unzip(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Файл повреждён или это не Excel');
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const files = new Map(), dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    files.set(name, { method, size, off });
    p += 46 + nl + xl + cl;
  }
  return async (name) => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
    const raw = buf.subarray(start, start + f.size);
    if (f.method === 0) return dec.decode(raw);
    const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return dec.decode(await new Response(s).arrayBuffer());
  };
}

const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(d)).replace(/&amp;/g, '&');
const colNo = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

async function readXlsx(buf) {
  const get = await unzip(buf);
  const shared = [];
  const ss = await get('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  // первый лист по книге
  const wb = (await get('xl/workbook.xml')) ?? '';
  const rels = (await get('xl/_rels/workbook.xml.rels')) ?? '';
  const rid = wb.match(/<sheet [^>]*r:id="([^"]+)"/)?.[1];
  const target = rels.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`))?.[1] ?? rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${rid}"`))?.[1] ?? 'worksheets/sheet1.xml';
  const sheet = await get(target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, ''));
  if (!sheet) throw new Error('В файле нет листа с данными');
  const out = [];
  for (const r of sheet.matchAll(/<row[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row = [];
    for (const c of (r[1] ?? '').matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = c[1].match(/r="([A-Z]+\d+)"/)?.[1], t = c[1].match(/t="(\w+)"/)?.[1], body = c[2] ?? '';
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let val = '';
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = unxml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
      else if (t === 'str' || t === 'b' || t === 'e') val = unxml(v ?? '');
      else if (v != null) val = Number(v);
      row[ref ? colNo(ref) : row.length] = val;
    }
    out.push(Array.from(row, (v) => v ?? ''));
  }
  return out;
}

// ---------- колонки
export const FIELDS = [
  ['date', 'Дата'], ['time', 'Время'], ['amount', 'Сумма'], ['name', 'Название'], ['cat', 'Категория'], ['acc', 'Счёт'], ['kind', 'Вид']
];
const HINTS = {
  date: /^(дата|date|дата операції|дата операции|день)/i,
  time: /^(время|час|time)$/i,
  amount: /(сумма|сума|amount|сумма операции|сума операції|сумма в валюте карты|сума в валюті картки)/i,
  name: /(название|опис|описание|назначение|призначення|description|merchant|магазин|контрагент|заметка|коментар|комментарий|note)/i,
  cat: /(категор|category)/i,
  acc: /(сч[её]т|рахунок|карта|account|card)/i,
  kind: /^(вид|тип|type)$/i
};
export function guessField(h) {
  const s = String(h ?? '').trim();
  if (!s || s.length > 40) return null;
  for (const [k, re] of Object.entries(HINTS)) if (re.test(s)) return k;
  return null;
}
export function guessMap(head) {
  const map = {};
  head.forEach((h, i) => { const k = guessField(h); if (k && map[k] == null) map[k] = i; });
  return map;
}

// ---------- значения
export function parseAmount(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v ?? '').trim().replace(/[\s  ₴$€]|грн|uah|usd|eur/gi, '').replace(/[−–—]/g, '-');
  if (!s) return null;
  if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);
  // «1.234,56» и «1,234.56»: последний разделитель — дробный
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > ld) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const pad = (n) => String(n).padStart(2, '0');
// → { y, m, d, hh, mm } или null; понимает 05.12.2026, 2026-12-05, 05/12/2026, число дней Excel и время в той же ячейке
export function parseDate(v, timeCell = '') {
  let y, m, d, hh = 12, mm = 0;
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const ms = Math.round((v - 25569) * 86400000), x = new Date(ms);
    y = x.getUTCFullYear(); m = x.getUTCMonth() + 1; d = x.getUTCDate();
    if (v % 1) { hh = x.getUTCHours(); mm = x.getUTCMinutes(); }
  } else {
    const s = String(v ?? '').trim();
    let r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (r) [y, m, d] = [r[1], r[2], r[3]].map(Number);
    else if ((r = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/))) { [d, m, y] = [r[1], r[2], r[3]].map(Number); if (y < 100) y += 2000; }
    else return null;
    const t = s.match(/(\d{1,2}):(\d{2})/);
    if (t) { hh = +t[1]; mm = +t[2]; }
  }
  if (timeCell !== '' && timeCell != null) {
    if (typeof timeCell === 'number' && timeCell < 1) { const mins = Math.round(timeCell * 1440); hh = Math.floor(mins / 60); mm = mins % 60; }
    else { const t = String(timeCell).match(/(\d{1,2}):(\d{2})/); if (t) { hh = +t[1]; mm = +t[2]; } }
  }
  if (!(y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 && hh < 24 && mm < 60)) return null;
  return { y, m, d, hh, mm };
}
// время по Киеву → ISO
export function kyivIso({ y, m, d, hh, mm }) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off = (t) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Kyiv', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)); const g = (k) => +p.find((x) => x.type === k).value; return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - t; };
  return new Date(guess - off(guess - off(guess))).toISOString();
}
export const dayOf = (p) => `${p.y}-${pad(p.m)}-${pad(p.d)}`;

const KINDS = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v.toLowerCase(), k]));
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');

// строки файла → операции для записи. accs: [{ id, name, cur, mono }], cats: [{ id, name, type }], acc0 — счёт по умолчанию
export function buildOps(table, map, { accs, cats, acc0 }) {
  const accBy = new Map(accs.filter((a) => !a.mono).map((a) => [norm(a.name), a]));
  const catBy = new Map();
  for (const c of cats) if (!c.debt) catBy.set(c.type + '|' + norm(c.name), c);
  return table.rows.map((r, i) => {
    const cell = (k) => (map[k] == null || map[k] === '' ? '' : r[map[k]]);
    const line = i + 1, o = { line };
    const dt = parseDate(cell('date'), cell('time'));
    if (!dt) return { ...o, err: 'нет даты' };
    const sum = parseAmount(cell('amount'));
    if (sum == null || sum === 0) return { ...o, err: 'нет суммы' };
    let action = KINDS[norm(cell('kind'))] ?? (sum < 0 ? 'EXPENSE' : 'INCOME');
    if (action === 'TRANSFER') return { ...o, err: 'переводы не загружаются' };
    const an = norm(cell('acc'));
    const acc = (an && accBy.get(an)) || accs.find((a) => a.id === acc0);
    if (!acc) return { ...o, err: 'не выбран счёт' };
    if (acc.mono) return { ...o, err: 'банковский счёт' };
    const type = action === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const cn = norm(cell('cat'));
    const cat = cn ? catBy.get(type + '|' + cn) : null;
    let name = String(cell('name') ?? '').trim();
    if (cn && norm(name) === cn) name = ''; // в выгрузке название без заметки — это имя категории
    return { ...o, date: kyivIso(dt), day: dayOf(dt), action, amount: Math.abs(sum), note: name, category_id: cat?.id ?? null, catName: cat?.name ?? (cn ? String(cell('cat')).trim() + ' (нет такой)' : 'Без категории'), account_id: acc.id, accName: acc.name, currency: acc.cur || 'UAH' };
  });
}

// уже есть такая операция: тот же день, сумма, вид и счёт
export function markDupes(list, existing) {
  const key = (day, action, amount, acc) => `${day}|${action}|${Math.round(amount * 100)}|${acc}`;
  const have = new Set(existing.map((t) => key(new Date(t.date).toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' }), t.action, Math.abs(t.amount), t.account_id)));
  for (const o of list) if (!o.err) o.dup = have.has(key(o.day, o.action, o.amount, o.account_id));
  return list;
}
