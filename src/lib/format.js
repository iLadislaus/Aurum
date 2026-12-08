// Формат сумм: «число, затем символ валюты», разряды неразрывным пробелом
const nf = (d) => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmt = (n, d = 0) => nf(d).format(n).replace(/[  ]/g, ' ');
export const money = (v, d = 0) => fmt(v, d) + ' ₴';
export const signed = (v, d = 2) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v), d);

import { plural as pl, _t, LOC } from './i18n.js';
// слово после числа: русские формы передаются как есть, перевод и правила языка — в i18n
export const plural = (n, a, b, c) => pl(n, a, b, c);
export const daysLabel = (d) => (d <= 0 ? _t('сегодня') : d === 1 ? _t('завтра') : _t('через {a} {b}', { a: d, b: plural(d, 'день', 'дня', 'дней') }));

const SYM = { UAH: '₴', USD: '$', EUR: '€' };
// «−1 313,04 ₴»: настоящий минус, символ валюты после числа
export const cash = (v, d = 2, cur = 'UAH') => (v < 0 ? '−' : '') + fmt(Math.abs(v), d) + ' ' + (SYM[cur] ?? cur);

// Карта Monobank BLACK / WHITE — для картинки карты в окнах операции
export const cardTheme = (name = '') => (/mono/i.test(name) ? (/\bblack\b/i.test(name) ? 'black' : /\bwhite\b/i.test(name) ? 'white' : null) : null);

// подпись свежести данных: «актуально на 20:29», а для прошлых дней с датой
export function actualLabel(at, now = Date.now()) {
  if (!at) return '';
  const d = new Date(at), tz = 'Europe/Kyiv';
  const day = (x) => x.toLocaleDateString(LOC, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: tz });
  const time = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', timeZone: tz });
  const date = day(d) === day(new Date(now)) ? '' : d.toLocaleDateString(LOC, { day: '2-digit', month: '2-digit', timeZone: tz }) + ', ';
  return _t('актуально на {a}', { a: date + time });
}
