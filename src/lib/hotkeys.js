// Горячие клавиши на компьютере. Пока курсор в поле ввода, работают только Esc и ⌘/Ctrl+F.
// 1–6 — разделы бокового меню, N — новая операция, / или ⌘/Ctrl+F — поиск по операциям, Esc — закрыть верхнее окно.
// На странице «Операции» ещё: ⌘/Ctrl+A — выбрать все, Delete — удалить выбранные (там свой обработчик).
import { view, closeTop, anyLayer, keys } from './desktop.svelte.js';
import { nav } from './nav.svelte.js';
import { an, openAnalytics } from './analytics.svelte.js';
import { bg } from './budget.svelte.js';
import { openNewOp } from './newop.svelte.js';
import { auth } from './auth.svelte.js';

const TABS = ['home', 'ops', 'accounts', 'budget', 'analytics', 'more'];

// на компьютере «Аналитика» — отдельная страница с учётными отчётами; на телефоне — окно отчёта
export function go(id) {
  if (id === 'analytics' && !view.desktop) { openAnalytics(bg.ym); return; }
  an.open = false;
  if (nav.tab !== id) nav.tab = id;
}

export const typing = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"]');

function onKey(e) {
  if (!view.desktop || !auth.session || e.defaultPrevented || e.isComposing) return;
  const mod = e.metaKey || e.ctrlKey;
  if (e.key === 'Escape') {
    if (closeTop()) { e.preventDefault(); return; }
    if (typing(e.target)) e.target.blur();
    return;
  }
  if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyF') {
    if (anyLayer()) return;
    e.preventDefault(); find();
    return;
  }
  if (mod || e.altKey || typing(e.target) || anyLayer()) return;
  const n = Number(e.key);
  if (n >= 1 && n <= TABS.length) { e.preventDefault(); go(TABS[n - 1]); return; }
  if (e.code === 'KeyN') { e.preventDefault(); openNewOp(); return; }
  if (e.key === '/') { e.preventDefault(); find(); }
}

function find() { go('ops'); keys.find = true; }

export function startHotkeys() {
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
