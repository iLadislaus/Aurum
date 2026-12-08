// Языки приложения: русский (исходный текст в коде), украинский и английский.
// Ключ перевода — сама русская фраза: t('Счета') вернёт «Рахунки» или «Accounts».
// Чего нет в словаре, показывается по-русски, так что новые фразы ничего не ломают.
// Язык выбирается при запуске; смена языка перезапускает приложение, поэтому t() не обязан быть реактивным.
import uk from '../i18n/uk.js';
import en from '../i18n/en.js';

export const LANGS = [
  { id: 'ru', name: 'Русский', ex: 'Продукты · Кошелёк' },
  { id: 'uk', name: 'Українська', ex: 'Продукти · Гаманець' },
  { id: 'en', name: 'English', ex: 'Groceries · Wallet' }
];
const IDS = LANGS.map((l) => l.id);
const KEY = 'aurum.lang';
const DICT = { ru: null, uk, en };
const LOCALES = { ru: 'ru-RU', uk: 'uk-UA', en: 'en-GB' };

function first() {
  try { const s = localStorage.getItem(KEY); if (IDS.includes(s)) return s; } catch { /* нет хранилища */ }
  const sys = (navigator.languages?.[0] || navigator.language || '').slice(0, 2).toLowerCase();
  return sys === 'uk' ? 'uk' : sys === 'en' ? 'en' : 'ru';
}

export const lang = first();
// для дат и чисел: toLocaleDateString(LOC, …)
export const LOC = LOCALES[lang];
if (typeof document !== 'undefined') document.documentElement.lang = lang;
// сохранённые экраны и справочники собраны на прошлом языке: после смены языка их выбрасываем
try {
  if (localStorage.getItem('aurum.cachelang') !== lang) {
    Object.keys(localStorage).filter((k) => k.startsWith('aurum.c2.') || k === 'aurum.refs1').forEach((k) => localStorage.removeItem(k));
    localStorage.setItem('aurum.cachelang', lang);
  }
} catch { /* нет хранилища */ }

// t('Привет, {name}', { name }) — подстановки в фигурных скобках
export function t(ru, vars) {
  let s = DICT[lang]?.[ru] ?? ru;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}

// русские существительные после числа: plural(5, 'операция', 'операции', 'операций') → выбирается по правилам языка
export function plural(n, one, few, many) {
  const w = [t(one), t(few), t(many)];
  if (lang === 'en') return Math.abs(n) === 1 ? w[0] : w[2];
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? w[2] : b === 1 ? w[0] : b >= 2 && b <= 4 ? w[1] : w[2];
}

// Название категории или счёта из базы на языке приложения (поле names: {ru, uk, en})
export const localName = (row) => (row?.names && row.names[lang]) || row?.name || '';

// Смена языка: запоминаем на устройстве и в аккаунте, затем перезапускаем приложение
export async function setLang(id, sb) {
  if (!IDS.includes(id) || id === lang) return;
  try { localStorage.setItem(KEY, id); } catch { /* ок */ }
  try { await sb?.auth.updateUser({ data: { lang: id } }); } catch { /* без сети язык сохранится только здесь */ }
  location.reload();
}

// После входа: язык, выбранный на другом устройстве, применяется и здесь
export function syncLang(user) {
  const want = user?.user_metadata?.lang;
  if (!IDS.includes(want) || want === lang) return;
  let mine = null;
  try { mine = localStorage.getItem(KEY); localStorage.setItem(KEY, want); } catch { return; }
  if (mine !== want) location.reload();
}
export const _t = t;

// Месяцы и дни недели на языке приложения
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const M = (o) => Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2021, i, 15)).toLocaleDateString(LOC, { ...o, timeZone: 'UTC' }));
// «январь», «січень», «January»
export const MONTHS = M({ month: 'long' }).map((s) => (lang === 'en' ? s : s.toLowerCase()));
export const MONTHS_CAP = MONTHS.map(cap);
// «янв», «січ», «Jan» (без точки)
export const MONTHS_SHORT = lang === 'ru' ? ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] : M({ month: 'short' }).map((s) => s.replace('.', ''));
// «января», «січня», «January» — для «с конца января», «8 января»
export const MONTHS_GEN = M({ day: 'numeric', month: 'long' }).map((s) => s.replace(/\d+/g, '').trim());
// Пн…Вс и понедельник…воскресенье (неделя с понедельника)
const D = (o) => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2021, 2, 1 + i)).toLocaleDateString(LOC, { ...o, timeZone: 'UTC' }));
export const DAYS_SHORT = D({ weekday: 'short' }).map((s) => cap(s.replace('.', '')));
export const DAYS = D({ weekday: 'long' }).map((s) => (lang === 'en' ? s : s.toLowerCase()));

// Название на трёх языках заполнено полностью
export const namesFull = (n) => LANGS.every((l) => n?.[l.id]?.trim());
export const emptyNames = () => ({ ru: '', uk: '', en: '' });
export const trimNames = (n) => Object.fromEntries(LANGS.map((l) => [l.id, (n?.[l.id] ?? '').trim()]));
