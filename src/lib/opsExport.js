// Выгрузка операций в Excel и CSV. Колонки те же, что понимает импорт: файл можно отредактировать и загрузить обратно.
import { canvas, buildXlsx, serial } from './xlsx.js';
import { giveFile } from './download.js';

export const KIND = { EXPENSE: 'Расход', INCOME: 'Доход', RETURN: 'Возврат', TRANSFER: 'Перевод' };
export const HEAD = ['Дата', 'Время', 'Вид', 'Название', 'Категория', 'Счёт', 'Сумма', 'Валюта', 'Источник'];
const CODE = { '₴': 'UAH', $: 'USD', '€': 'EUR' };
const kyiv = (iso) => {
  const d = new Date(iso);
  return { day: d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' }), time: d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' }) };
};
// сумма со знаком: расход с минусом, доход и возврат с плюсом, перевод как есть
const signed = (t) => (t.action === 'TRANSFER' ? t.amount : t.action === 'EXPENSE' ? -Math.abs(t.amount) : Math.abs(t.amount));

export function opsRows(ops) {
  return ops.map((t) => {
    const { day, time } = kyiv(t.date);
    return { day, time, kind: KIND[t.action] ?? t.action, name: t.name, cat: t.cat, acc: t.acc, sum: signed(t), cur: CODE[t.sym] ?? t.sym, src: t.mono ? 'Банк' : 'Вручную' };
  });
}

const stamp = () => new Date().toLocaleDateString('sv-SE');
export const exportName = (label, ext) => `Aurum_операции_${label.replace(/\s+/g, '_')}_${stamp()}.${ext}`;

export function opsCsv(ops) {
  const q = (v) => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [HEAD.join(';')];
  for (const r of opsRows(ops)) {
    const [y, m, d] = r.day.split('-');
    lines.push([`${d}.${m}.${y}`, r.time, r.kind, r.name, r.cat, r.acc, String(r.sum).replace('.', ','), r.cur, r.src].map(q).join(';'));
  }
  // BOM и «;» — так Excel с русскими настройками сразу открывает файл по колонкам
  return '﻿' + lines.join('\r\n');
}

export function opsXlsx(ops) {
  const rows = opsRows(ops);
  const s = canvas('Операции', [92, 56, 76, 240, 170, 170, 110, 62, 80], null, 22);
  const head = { b: true, sz: 10, color: '5A4512', fill: 'F4E6C3', bb: ['C99A2E'], valign: 'center' };
  HEAD.forEach((h, c) => s.put(c, 0, 1, h, { ...head, align: c === 6 ? 'right' : 'left' }));
  s.height(0, 26);
  rows.forEach((r, i) => {
    const y = i + 1, z = i % 2 ? { fill: 'FBF8F1' } : {};
    s.put(0, y, 1, serial(r.day), { ...z, fmt: 'dd.mm.yyyy' });
    s.put(1, y, 1, r.time, { ...z, color: '7C8191' });
    s.put(2, y, 1, r.kind, z);
    s.put(3, y, 1, r.name, { ...z, b: true });
    s.put(4, y, 1, r.cat, z);
    s.put(5, y, 1, r.acc, { ...z, color: '555B6B' });
    s.put(6, y, 1, r.sum, { ...z, b: true, align: 'right', fmt: '#,##0.00;-#,##0.00', color: r.sum > 0 && r.kind !== 'Перевод' ? '2E7D32' : '14161C' });
    s.put(7, y, 1, r.cur, { ...z, color: '7C8191' });
    s.put(8, y, 1, r.src, { ...z, color: '7C8191' });
  });
  s.freeze = 1;
  s.filter = `A1:I${Math.max(2, rows.length + 1)}`;
  return buildXlsx([s]);
}

export async function exportOps(ops, label, kind) {
  if (kind === 'csv') return giveFile(new TextEncoder().encode(opsCsv(ops)), exportName(label, 'csv'), 'text/csv');
  return giveFile(opsXlsx(ops), exportName(label, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
