<script>
  import { _t, MONTHS_SHORT, MONTHS_CAP, MONTHS_GEN, lang } from '../lib/i18n.js';
  import { LOC } from '../lib/i18n.js';
  import { onMount, tick, untrack } from 'svelte';
  import { loadCategories, loadAccList, opsLoader, deleteOp, repeatOp, clearSplits, unmergeOp, setOpCategory } from '../lib/data.js';
  import { SvelteSet } from 'svelte/reactivity';
  import { view, keys, anyLayer } from '../lib/desktop.svelte.js';
  import { typing } from '../lib/hotkeys.js';
  import { exportOps } from '../lib/opsExport.js';
  import { openImport } from '../lib/importwin.svelte.js';
  import { openCatPick } from '../lib/catpick.svelte.js';
  import { peek, refresh, put } from '../lib/cache.svelte.js';
  import { prefetchAll } from '../lib/prefetch.js';
  import { fmt, cash, plural } from '../lib/format.js';
  import { bd } from '../lib/budget.svelte.js';
  import { monthKey } from '../lib/budget.js';
  import Icon from '../lib/Icon.svelte';
  import OpAvatar from '../lib/OpAvatar.svelte';
  import { logoFor } from '../lib/brands.svelte.js';
  import SwipeRow from '../lib/SwipeRow.svelte';
  import { sw } from '../lib/swipe.svelte.js';
  import { openOp } from '../lib/opcard.svelte.js';
  import { openCtx } from '../lib/ctxmenu.svelte.js';
  import { longpress } from '../lib/longpress.js';
  import { openNewOp } from '../lib/newop.svelte.js';
  import { flyOpen } from '../lib/fly.js';
  import Skeleton from '../lib/Skeleton.svelte';
  import UncatBanner from '../lib/UncatBanner.svelte';
  import OpsPeriod from '../lib/OpsPeriod.svelte';
  import OpsFilters from '../lib/OpsFilters.svelte';
  import OpsChips from '../desk/OpsChips.svelte';
  import { per, fl, perKey, perWord, resetPeriod, customLabel, applyFilters, activeCount, toggle, setCatEnvs, TYPES, SUMR, SRC, FLAGS } from '../lib/opsfilter.svelte.js';

  const PAGE = 50;

  let err = $state('');
  let q = $state('');
  let searching = $state(false);
  let focused = $state(false);
  let fpOpen = $state(false);
  let onlyUncat = $state(false);
  let limit = $state(PAGE);
  let busy = $state(false);
  let sentinel = $state();
  // плашка с итогом показывается, когда карточка итогов прокручена вверх
  let col = $state(false), card = $state();
  $effect(() => {
    if (!card) return;
    const io = new IntersectionObserver(([e]) => { col = !e.isIntersecting && e.boundingClientRect.bottom < 90; });
    io.observe(card);
    return () => io.disconnect();
  });
  let inputEl = $state();
  let accs = $state(peek('ops.accs')?.list ?? []);
  let cats = $state(peek('cats')?.list ?? []);

  // данные за выбранный период: Все, месяц, год или свой период
  const MS = MONTHS_SHORT;
  let periodText = $derived(per.mode === 'all' ? _t('Всё время') : per.mode === 'year' ? _t('{a} год', { a: per.yr }) : per.mode === 'custom' ? customLabel() : `${MS[per.m]} ${per.y}`);
  const MF = MONTHS_CAP;
  let periodFull = $derived(per.mode === 'month' ? `${MF[per.m]} ${per.y}` : periodText);
  let key = $derived(perKey());
  let data = $derived(peek(key));
  let base = $derived(data?.ops ?? []);

  async function load(k) {
    err = '';
    try { await refresh(k, opsLoader(k)); }
    catch (e) { if (!peek(k)) err = e.message || _t('Не удалось загрузить операции'); }
  }
  $effect(() => { const k = key; untrack(() => { limit = PAGE; onlyUncat = false; load(k); }); });
  onMount(() => {
    refresh('ops.accs', loadAccList).then((d) => (accs = d.list)).catch(() => {});
    refresh('cats', loadCategories).then((d) => (cats = d.list)).catch(() => {});
  });

  // фильтры по чипсам, затем умный поиск: по названию, категории, счёту, заметке и по сумме («500», «1 240,5»)
  const num = (s) => s.replace(/[\s ]/g, '').replace(',', '.');
  let found = $derived.by(() => {
    setCatEnvs(cats);
    let l = applyFilters(base);
    if (onlyUncat) l = l.filter((t) => t.uncat);
    const s = q.trim().toLowerCase();
    if (!s) return l;
    const n = num(s);
    return l.filter((t) => (t.name + ' ' + t.cat + ' ' + t.acc + ' ' + t.note).toLowerCase().includes(s)
      || (/^[\d.]+$/.test(n) && String(Math.abs(t.amount)).replace(/\.0+$/, '').includes(n)));
  });
  const nfil = $derived(activeCount());

  // итоги выбранного по гривневым счетам: возвращённое вычтено из самой покупки, возвраты не считаются
  let tot = $derived.by(() => {
    let exp = 0, inc = 0;
    for (const t of found) {
      if (t.foreign || t.action === 'TRANSFER') continue;
      if (t.action === 'EXPENSE') exp += Math.abs(t.ev ?? t.v); else if (t.action !== 'RETURN') inc += t.amount;
    }
    return { exp, inc, net: inc - exp };
  });
  let uncatCount = $derived(base.filter((t) => t.uncat).length);

  // подсказки под полем поиска: появляются, когда тапнули в поле; выбранное превращается в золотую капсулу
  const TL = Object.fromEntries(TYPES.map((x) => [x[0], x[1]]));
  let sugg = $derived.by(() => {
    if (!focused) return [];
    const s = q.trim().toLowerCase(), hit = (n) => !s || n.toLowerCase().includes(s);
    const mm = new Map(), cm = new Map();
    for (const t of base) {
      if (t.action === 'TRANSFER') continue;
      mm.set(t.name, (mm.get(t.name) ?? 0) + 1);
      const id = t.uncat ? 'none' : t.category_id; if (id != null) cm.set(id, (cm.get(id) ?? 0) + 1);
    }
    const out = [];
    const mers = [...mm].filter(([n]) => !fl.mers.includes(n) && hit(n)).sort((x, y) => y[1] - x[1]).slice(0, s ? 5 : 4);
    out.push(...mers.map(([n, c]) => ({ g: _t('МАГАЗИНЫ'), k: 'mers', v: n, label: n, c, icon: 'cart' })));
    const cs = [...cm].map(([id, c]) => ({ id, c, name: id === 'none' ? _t('Без категории') : cats.find((x) => x.id === id)?.name ?? '' }))
      .filter((x) => x.name && !fl.cats.includes(x.id) && hit(x.name)).sort((x, y) => y.c - x.c).slice(0, s ? 4 : 3);
    out.push(...cs.map((x) => ({ g: _t('КАТЕГОРИИ'), k: 'cats', v: x.id, label: x.name, c: x.c, icon: 'tag' })));
    if (s) {
      out.push(...TYPES.filter((x) => !fl.types.includes(x[0]) && hit(x[1])).map((x) => ({ g: _t('ВИД'), k: 'types', v: x[0], label: x[1], icon: x[2] })));
      out.push(...accs.filter((a) => !fl.accs.includes(a.id) && hit(a.name)).slice(0, 3).map((a) => ({ g: _t('СЧЕТА'), k: 'accs', v: a.id, label: a.name, icon: 'wallet' })));
    }
    return out;
  });
  function chosen(x) { toggle(x.k, x.v); q = ''; inputEl?.focus(); }

  // капсулы выбранного: свой период и все фильтры; крестик снимает, период возвращается на текущий месяц
  // компьютер: накопленные доходы и расходы по дням периода для мини-графиков в карточках
  let spark = $derived.by(() => {
    if (!view.desktop) return null;
    const by = new Map();
    for (const t of found) {
      if (t.foreign || t.action === 'TRANSFER' || t.action === 'RETURN') continue;
      const k = dayKey(t.date), o = by.get(k) ?? { i: 0, e: 0 };
      if (t.action === 'EXPENSE') o.e += Math.abs(t.ev ?? t.v); else o.i += t.amount;
      by.set(k, o);
    }
    let days = [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (days.length > 62) { const m = new Map(); for (const [k, o] of days) { const mk = k.slice(0, 7), x = m.get(mk) ?? { i: 0, e: 0 }; x.i += o.i; x.e += o.e; m.set(mk, x); } days = [...m]; }
    let ci = 0, ce = 0;
    const pts = days.map(([, o]) => { ci += o.i; ce += o.e; return [ci, ce, ci - ce]; });
    // плавная линия накопления в рамке 300×48 и заливка под ней; конец линии — для пульсирующей точки
    const line = (j) => {
      const v = pts.map((p) => p[j]);
      if (v.length < 2 || v.every((x) => x === 0)) return null;
      const lo = Math.min(0, ...v), hi = Math.max(0, ...v), rg = hi - lo || 1;
      const xy = v.map((x, i) => [(i / (v.length - 1)) * 300, 44 - ((x - lo) / rg) * 40]);
      let d = `M${xy[0][0].toFixed(1)} ${xy[0][1].toFixed(1)}`;
      for (let i = 1; i < xy.length; i++) { const [x0, y0] = xy[i - 1], [x1, y1] = xy[i], mx = (x0 + x1) / 2; d += ` C${mx.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`; }
      return { d, area: d + ' L300 48 L0 48 Z', y: xy[xy.length - 1][1] };
    };
    return { inc: line(0), exp: line(1), net: line(2), n: { i: found.filter((t) => t.action === 'INCOME' && !t.foreign).length, e: found.filter((t) => t.action === 'EXPENSE' && !t.foreign).length } };
  });
  // компьютер: подписи-капсулы в шапке — ожидаемый доход из плана бюджета и сравнение расходов с прошлым месяцем
  const MDAT = lang === 'ru' ? ['январю', 'февралю', 'марту', 'апрелю', 'маю', 'июню', 'июлю', 'августу', 'сентябрю', 'октябрю', 'ноябрю', 'декабрю'] : MONTHS_GEN;
  const nowYM = new Date().getFullYear() * 12 + new Date().getMonth();
  let kchips = $derived.by(() => {
    if (!view.desktop || per.mode !== 'month') return { inc: '', exp: '' };
    const b = bd[monthKey(per.y, per.m)];
    let inc = '';
    if (b) { const l = b.cats.filter((c) => c.income); const want = Math.max(0, l.reduce((s, c) => s + c.plan, 0) - l.reduce((s, c) => s + c.fact, 0)); if (want > 0) inc = _t('ожидается {a} ₴', { a: fmt(want) }); }
    let exp = '';
    const ms = peek('home')?.months, ym = per.y * 12 + per.m, idx = ms ? ms.length - 1 - (nowYM - ym) : -1;
    if (ms && idx >= 1 && idx < ms.length && ms[idx - 1].expense > 0) { const pc = Math.round((tot.exp / ms[idx - 1].expense - 1) * 100); exp = _t('{a}{b}% к {c}', { a: pc > 0 ? '+' : pc < 0 ? '−' : '', b: Math.abs(pc), c: MDAT[(ym - 1) % 12] }); }
    return { inc, exp, up: exp.startsWith('+') };
  });
  // дней периода, прошедших на сегодня: для «… ₴ в день»
  let pdays = $derived.by(() => {
    if (per.mode !== 'month') return 0;
    const ym = per.y * 12 + per.m, dim = new Date(per.y, per.m + 1, 0).getDate();
    return ym < nowYM ? dim : ym === nowYM ? new Date().getDate() : 0;
  });
  // на компьютере счета, категории, сумму и вид показывают кнопки фильтров, поэтому их ярлыки не дублируем
  const shownCaps = $derived(view.desktop ? caps.filter((c) => /^[mrf]/.test(c.id) || (c.id[0] === 't' && !typeSeg)) : caps);
  const typeSeg = $derived(!fl.types.length ? 'all' : fl.types.length === 1 && fl.types[0] === 'EXPENSE' ? 'exp' : fl.types.length === 1 && fl.types[0] === 'INCOME' ? 'inc' : '');
  const setType = (k) => { fl.types = k === 'exp' ? ['EXPENSE'] : k === 'inc' ? ['INCOME'] : []; };

  let caps = $derived.by(() => {
    const o = [];
    if (per.mode === 'custom') o.push({ id: 'per', label: customLabel(), icon: 'calendar', off: resetPeriod });
    for (const v of fl.types) o.push({ id: 't' + v, label: TL[v], icon: TYPES.find((x) => x[0] === v)[2], off: () => toggle('types', v) });
    for (const v of fl.accs) o.push({ id: 'a' + v, label: accs.find((a) => a.id === v)?.name ?? '…', icon: 'wallet', off: () => toggle('accs', v) });
    for (const v of fl.envs) o.push({ id: 'e' + v, label: '✉ ' + (accs.find((a) => a.id === v)?.name ?? '…'), icon: 'mail', off: () => toggle('envs', v) });
    for (const v of fl.cats) o.push({ id: 'c' + v, label: v === 'none' ? _t('Без категории') : cats.find((c) => c.id === v)?.name ?? '…', icon: 'tag', off: () => toggle('cats', v) });
    for (const v of fl.mers) o.push({ id: 'm' + v, label: v, icon: 'cart', shop: v, off: () => toggle('mers', v) });
    if (fl.sum >= 0) o.push({ id: 's', label: SUMR[fl.sum][0] + ' ₴', icon: 'coin', off: () => (fl.sum = -1) });
    for (const v of fl.src) o.push({ id: 'r' + v, label: SRC.find((x) => x[0] === v)[1], icon: SRC.find((x) => x[0] === v)[2], off: () => toggle('src', v) });
    for (const v of fl.flags) o.push({ id: 'f' + v, label: FLAGS.find((x) => x[0] === v)[1], icon: FLAGS.find((x) => x[0] === v)[2], off: () => toggle('flags', v) });
    return o;
  });

  const dayKey = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });
  function dayTitle(k) {
    const today = dayKey(new Date().toISOString());
    const diff = Math.round((new Date(today) - new Date(k)) / 86400000);
    if (diff <= 0) return _t('Сегодня');
    if (diff === 1) return _t('Вчера');
    const d = new Date(k + 'T12:00:00');
    return d.toLocaleDateString(LOC, { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  }
  // сортировка таблицы на компьютере: по дате (с днями), иначе одним списком
  let sort = $state({ k: 'date', dir: -1 });
  const SORTF = { date: (t) => t.date, name: (t) => t.name.toLowerCase(), cat: (t) => t.cat.toLowerCase(), acc: (t) => (t.acc || '').toLowerCase(), amount: (t) => t.v };
  const sortBy = (k) => { sort = sort.k === k ? { k, dir: -sort.dir } : { k, dir: k === 'date' || k === 'amount' ? -1 : 1 }; };
  let sorted = $derived.by(() => {
    if (sort.k === 'date' && sort.dir < 0) return found;
    const f = SORTF[sort.k];
    return [...found].sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  });
  // порции по 50: остальное подгружается при прокрутке
  let shownList = $derived(sorted.slice(0, limit));
  let groups = $derived.by(() => {
    const out = [];
    if (sort.k !== 'date') return shownList.length ? [{ k: 'all', title: '', sum: 0, items: shownList }] : [];
    for (const t of shownList) {
      const k = dayKey(t.date);
      let g = out.at(-1);
      if (!g || g.k !== k) out.push((g = { k, title: dayTitle(k), sum: 0, items: [] }));
      g.items.push(t);
      if (!t.foreign && t.action !== 'TRANSFER') g.sum += t.ev ?? t.v;
    }
    return out;
  });

  $effect(() => {
    if (!sentinel) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting && limit < found.length) limit += PAGE; }, { rootMargin: '400px' });
    io.observe(sentinel);
    return () => io.disconnect();
  });
  $effect(() => { q; onlyUncat; applyFilters; fl.types.length; fl.accs.length; fl.cats.length; fl.mers.length; fl.sum; fl.src.length; fl.flags.length; limit = PAGE; });

  // поиск открывается только по лупе и без подсказок; закрывается касанием в сторону. Выбранные фильтры остаются, пока их не снимут крестиком
  function closeSearch() { searching = false; focused = false; fpOpen = false; q = ''; inputEl?.blur(); }
  function toggleSearch() { if (searching) closeSearch(); else searching = true; }
  function away(e) {
    if (!searching) return;
    const t = e.target;
    if (t.closest?.('.hb')) return;
    // на компьютере поиск не прячется: касание мимо только убирает подсказки
    if (view.desktop) { if (!t.closest?.('.sg')) focused = false; return; }
    if (t.closest?.('.sg, .frow, .fpwrap')) { if (!t.closest('.sg')) { focused = false; inputEl?.blur(); } return; }
    closeSearch();
  }
  function togglePanel() { focused = false; inputEl?.blur(); fpOpen = !fpOpen; }

  // удаление и повтор: сразу правим список на экране, потом синхронизируем счета и главную
  // удаление: сначала вопрос «точно удалить?», потом операция пропадает из списка и из базы
  let askDel = $state(null);
  async function confirmDel() {
    const t = askDel; askDel = null;
    if (!t || t.mono) return;
    const k = key, old = peek(k);
    put(k, { ...old, ops: old.ops.filter((x) => x.id !== t.id) });
    try { await deleteOp(t.id); prefetchAll(true); }
    catch (e) { put(k, old); err = e.message || _t('Не удалось удалить'); }
  }
  async function unsplit(t) {
    try { await clearSplits(t.id); await load(key); prefetchAll(true); }
    catch (e) { err = e.message || _t('Не удалось убрать разделение'); }
  }
  async function repeat(t) {
    if (t.mono) return;
    busy = true;
    try { await repeatOp(t); await load(key); prefetchAll(true); }
    catch (e) { err = e.message || _t('Не удалось повторить'); }
    busy = false;
  }
  // жесты: вправо — разделить, влево — изменить; у банковских операций «Изменить» открывает карточку (категория), удалять и повторять их нельзя
  async function unpair(t) {
    try { await unmergeOp(t); prefetchAll(true); } catch (e) { err = e.message || _t('Не удалось разъединить'); }
  }
  const editOp = (t) => (t.mono ? openOp(t, key) : openNewOp(t));
  const splitOp = (t) => openOp(t, key, 'split');
  const menuOp = (el, t) => openCtx(el, [
    { t: _t('Изменить'), icon: 'pen', run: () => editOp(t) },
    ...(t.paired ? [{ t: _t('Разъединить'), icon: 'close', run: () => unpair(t) }] : []),
    ...(t.action !== 'TRANSFER' ? [{ t: _t('Разделить'), icon: 'split', run: () => splitOp(t) }] : []),
    ...(t.splits ? [{ t: _t('Убрать разделение'), icon: 'close', run: () => unsplit(t) }] : []),
    ...(!t.mono ? [...(!t.splits ? [{ t: _t('Повторить'), icon: 'copy', run: () => repeat(t) }] : []), { t: _t('Удалить'), icon: 'trash', danger: true, sep: true, run: () => (askDel = t) }] : [])
  ]);
  // ---------- компьютер: поиск всегда открыт, выбор нескольких строк, действия над выбранными, экспорт и импорт
  $effect(() => { if (view.desktop) searching = true; else untrack(closeSearch); });
  $effect(() => { if (keys.find) untrack(async () => { keys.find = false; searching = true; await tick(); inputEl?.focus(); }); });
  $effect(() => { if (keys.changed) untrack(() => load(key)); });

  const sel = new SvelteSet();
  let anchor = null;
  $effect(() => { key; untrack(() => { sel.clear(); anchor = null; }); });
  let selOps = $derived(found.filter((t) => sel.has(t.id)));
  let selSum = $derived(selOps.reduce((s, t) => s + (t.foreign || t.action === 'TRANSFER' ? 0 : t.v), 0));
  let allSel = $derived(found.length > 0 && selOps.length === found.length);
  function pickRow(t, e) {
    if (e?.shiftKey && anchor != null) {
      const ids = shownList.map((x) => x.id), a = ids.indexOf(anchor), b = ids.indexOf(t.id);
      if (a >= 0 && b >= 0) { for (let i = Math.min(a, b); i <= Math.max(a, b); i++) sel.add(ids[i]); anchor = t.id; return; }
    }
    if (sel.has(t.id)) sel.delete(t.id); else sel.add(t.id);
    anchor = t.id;
  }
  const toggleAll = () => { if (allSel) sel.clear(); else for (const t of found) sel.add(t.id); };
  function rowClick(e, t) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) { e.preventDefault(); pickRow(t, e); return; }
    openOp(t, key);
  }

  let note = $state(''), noteT = 0;
  const say = (m) => { note = m; clearTimeout(noteT); noteT = setTimeout(() => (note = ''), 2800); };
  let work = $state('');
  async function bulk(label, list, fn) {
    if (!list.length) return;
    work = label;
    let n = 0;
    try { for (const t of list) { await fn(t); n++; } }
    catch (e) { err = e.message || _t('Не получилось'); say(_t('Сделано {a} из {b}: {c}', { a: n, b: list.length, c: err })); }
    sel.clear(); work = '';
    await load(key); prefetchAll(true);
    return n;
  }
  let askBulk = $state(false);
  let delList = $derived(selOps.filter((t) => !t.mono));
  async function bulkDelete() {
    askBulk = false;
    const n = await bulk(_t('Удаляю…'), delList, (t) => deleteOp(t.id));
    if (n) say(_t('Удалено: {a}', { a: n }));
  }
  async function bulkRepeat() {
    const l = selOps.filter((t) => !t.mono && !t.splits);
    if (!l.length) { say(_t('Банковские и разделённые операции повторить нельзя')); return; }
    const n = await bulk(_t('Повторяю…'), l, (t) => repeatOp(t));
    if (n) say(_t('Повторено с сегодняшней датой: {a}', { a: n }));
  }
  function bulkCat() {
    const l = selOps.filter((t) => t.action !== 'TRANSFER' && !t.splits);
    if (!l.length) { say(_t('У переводов и разделённых операций категорию так не поменять')); return; }
    const types = new Set(l.map((t) => (t.action === 'INCOME' ? 'INCOME' : 'EXPENSE')));
    if (types.size > 1) { say(_t('Выберите только расходы или только доходы')); return; }
    openCatPick([...types][0], l.length, async (c) => {
      const n = await bulk(_t('Меняю категорию…'), l, (t) => setOpCategory(t.id, c.id));
      if (n) say(_t('Категория «{a}»: {b}', { a: c.name, b: n }));
    });
  }
  const exportMenu = (el, list, label) => openCtx(el, [
    { t: 'Excel (.xlsx)', icon: 'down', run: () => exportOps(list, label, 'xlsx') },
    { t: _t('CSV для таблиц'), icon: 'down', run: () => exportOps(list, label, 'csv') }
  ]);
  function deskKeys(e) {
    if (!view.desktop || anyLayer() || askBulk || askDel || typing(e.target) || e.altKey) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.code === 'KeyA') { e.preventDefault(); for (const t of found) sel.add(t.id); return; }
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); if (delList.length) askBulk = true; else say(_t('Банковские операции удалить нельзя')); return; }
    if (e.key === 'Escape' && sel.size) sel.clear();
  }
  const COLS = [['name', _t('Операция')], ['cat', _t('Категория')], ['acc', _t('Счёт')], ['amount', _t('Сумма')]];
  const hm = (iso) => new Date(iso).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' });
  const dm = (iso) => new Date(iso).toLocaleDateString(LOC, { day: 'numeric', month: 'short', timeZone: 'Europe/Kyiv' });

  const sgn = (t) => (t.action === 'TRANSFER' ? '' : t.v > 0 ? '+' : '−');
  const amt = (t) => sgn(t) + fmt(Math.abs(t.action === 'TRANSFER' ? t.amount : t.v), t.foreign ? 2 : Math.abs(t.amount) % 1 ? 2 : 0) + ' ' + t.sym;
</script>

<svelte:window onpointerdown={away} onkeydown={deskKeys} />

<section>
  <div class="head rise">
    <div>{#if view.desktop}<div class="sub">{periodFull} · {found.length} {found.length % 10 === 1 && found.length % 100 !== 11 ? _t('операция') : [2, 3, 4].includes(found.length % 10) && ![12, 13, 14].includes(found.length % 100) ? _t('операции') : _t('операций')}</div>{/if}<h1 class="large-title">{_t('Операции')}</h1></div>
    {#if view.desktop}
      <div class="db">
        <div class="tseg">{#each [['all', _t('Все')], ['exp', _t('Расходы')], ['inc', _t('Доходы')]] as [k, t] (k)}<button class:on={typeSeg === k} onclick={() => setType(k)}>{t}</button>{/each}</div>
        <button class="btn" onclick={openImport} title={_t('Загрузить операции из Excel или CSV')}>{_t('Импорт')}</button>
        <button class="btn" disabled={!found.length} onclick={(e) => exportMenu(e.currentTarget, found, periodText)} title={_t('Выгрузить в Excel или CSV')}>Excel</button>
        <button class="btn gold" onclick={() => openNewOp()} title="N">+ {_t('Операция')}</button>
      </div>
    {:else}
    <div class="hb">
      <button class="rf" class:on={searching || nfil > 0} aria-label={_t('Поиск')} onclick={toggleSearch}><Icon name={searching ? 'plus' : 'search'} size={20} />{#if nfil > 0 && !searching}<i class="bd">{nfil}</i>{/if}</button>
      <button class="rf plus" aria-label={_t('Новая операция')} onclick={(e) => flyOpen(e, () => openNewOp())}><Icon name="plus" size={20} /></button>
    </div>
    {/if}
  </div>

  {#if view.desktop && data}
    <!-- шапка по макету «Операции v2»: одна карточка, три колонки, мини-графики накопления рисуются при появлении -->
    {#snippet kspark(sp, col, id)}
      <div class="spk">
        {#if sp}
          {#key sp.d}
            <svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={col} stop-opacity=".35" /><stop offset="1" stop-color={col} stop-opacity="0" /></linearGradient></defs>
              <path class="fade" d={sp.area} fill="url(#{id})" /><path class="draw" pathLength="1" d={sp.d} fill="none" stroke={col} />
            </svg>
            <i class="end" style:top="{sp.y}px" style:background={col} style:box-shadow="0 0 10px {col}"></i>
          {/key}
        {:else}
          <svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44 L300 44" fill="none" stroke={col} stroke-dasharray="4 5" opacity=".6" /></svg>
        {/if}
      </div>
    {/snippet}
    <div class="kp3 rise">
      <div class="kp">
        <div class="kt"><span><i style:background="#7ED08A"></i>{_t('Доходы')}</span>{#if kchips.inc}<em class="cg">{kchips.inc}</em>{:else if !tot.inc}<em class="cg cr">{_t('доходов пока нет')}</em>{/if}</div>
        {#key key}<div class="kv pos">+{fmt(tot.inc, 0)}<small>₴</small></div>{/key}
        {@render kspark(spark?.inc, '#7ED08A', 'kgi')}
        <div class="kc2">{spark?.n.i ? `${spark.n.i} ${plural(spark.n.i, _t('поступление'), _t('поступления'), _t('поступлений'))}` : _t('поступлений за период нет')}</div>
      </div>
      <div class="kp">
        <div class="kt"><span><i style:background="#E8C277"></i>{_t('Расходы')}</span>{#if kchips.exp}<em class="cg" class:cw={!kchips.up} class:cr={kchips.up}>{kchips.exp}</em>{/if}</div>
        {#key key}<div class="kv">{tot.exp ? '−' : ''}{fmt(tot.exp, 0)}<small>₴</small></div>{/key}
        {@render kspark(spark?.exp, '#E8C277', 'kge')}
        <div class="kc2">{spark?.n.e ?? 0} {plural(spark?.n.e ?? 0, _t('операция'), _t('операции'), _t('операций'))}{pdays ? _t(' · {a} ₴ в день', { a: fmt(tot.exp / pdays, 0) }) : ''}</div>
      </div>
      <div class="kp">
        <div class="kt"><span><i style:background={tot.net < 0 ? '#FF8A7E' : '#F6E3A1'}></i>{_t('Накоплено')}</span>{#if tot.inc > 0 && tot.net >= 0}<em class="cg">{Math.round((tot.net / tot.inc) * 100)}% {_t('дохода')}</em>{:else if tot.inc > 0}<em class="cg cr">{_t('расходы больше доходов')}</em>{:else if tot.exp > 0}<em class="cg cr">{_t('доходов пока нет')}</em>{/if}</div>
        {#key key}<div class="kv" class:neg={tot.net < 0} class:gt={tot.net >= 0}>{tot.net >= 0 ? '+' : '−'}{fmt(Math.abs(tot.net), 0)}<small>₴</small></div>{/key}
        {@render kspark(spark?.net, tot.net < 0 ? '#FF8A7E' : '#F6E3A1', 'kgn')}
        <div class="kc2">{_t('доходы минус расходы')}<span class="wd">{` · ${periodFull.toLowerCase()}`}</span></div>
      </div>
    </div>
  {/if}

  <div class:srow={view.desktop}>
  {#if searching}
    <div class="sg">
      <label><Icon name="search" size={16} /><input id="opq" type="search" placeholder={_t('Название, место, счёт или сумма')} autocomplete="off" bind:this={inputEl} bind:value={q} onfocus={() => { focused = true; fpOpen = false; }} /></label>
      {#if sugg.length}
        <div class="dd" role="listbox">
          {#each sugg as x, i (x.k + x.v)}
            {#if i === 0 || sugg[i - 1].g !== x.g}<div class="gl">{x.g}</div>{/if}
            <button class="it" role="option" aria-selected="false" onpointerdown={(e) => e.preventDefault()} onclick={() => chosen(x)}>
              {#if x.k === 'mers' && logoFor(x.v)}<span class="lg"><OpAvatar icon={x.icon} size={32} name={x.v} /></span>{:else}<span class="ico"><Icon name={x.icon} size={15} /></span>{/if}<span class="nm">{x.label}</span>{#if x.c}<span class="ct">{x.c}</span>{/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  {#if view.desktop}<OpsChips {accs} {cats} />{/if}
  </div>

  {#if (searching && !view.desktop) || shownCaps.length}
    <div class="frow">
      {#if searching && !view.desktop}
        <button class="addf" class:on={fpOpen} onclick={togglePanel}><Icon name="sliders" size={15} />{caps.length ? _t('Фильтры') : _t('Добавить фильтры')}<span class="cv" class:up={fpOpen}><Icon name="chevron" size={14} /></span></button>
      {/if}
      {#each shownCaps as c (c.id)}
        {@const pic = c.shop && logoFor(c.shop)}
        <span class="cap" class:pic>{#if pic}<OpAvatar icon={c.icon} size={24} name={c.shop} />{:else}<Icon name={c.icon} size={14} />{/if}{c.label}<button aria-label={_t('Убрать')} onclick={c.off}><Icon name="close" size={14} /></button></span>
      {/each}
    </div>
  {/if}

  {#if searching && fpOpen && !view.desktop}
    <div class="fpwrap"><OpsFilters ops={base} {accs} {cats} /></div>
  {/if}

  <!-- пока открыты подсказки поиска, переключатель периода убран: они занимают первый экран -->
  {#if !view.desktop}<div hidden={sugg.length > 0}><OpsPeriod /></div>{/if}
  {#if data && !view.desktop}
    <div class="sm" bind:this={card}>
      <div class="r"><div><span>{_t('Расходы')}</span><b>{tot.exp ? '−' : ''}{cash(tot.exp, 0)}</b></div><div><span>{_t('Доходы')}</span><b class:pos={tot.inc > 0}>{tot.inc > 0 ? '+' : ''}{cash(tot.inc, 0)}</b></div></div>
      <div class="pb"><i class="e" style:flex={Math.max(tot.exp, 1)}></i><i class="g" style:flex={Math.max(tot.inc, 1)}></i></div>
      <div class="nt"><span>{nfil || q.trim() ? _t('Итого по выбранному · ') + found.length : _t('Итого ') + perWord()}</span><b class:pos={tot.net >= 0}>{tot.net >= 0 ? '+' : '−'}{cash(Math.abs(tot.net), 0)}</b></div>
    </div>
    <!-- тонкая плашка: появляется, когда карточка итогов уехала вверх; высоты не меняет, поэтому ничего не пересчитывается -->
    <div class="pw"><button class="pill" class:on={col} tabindex={col ? 0 : -1} onclick={() => card?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })}><span>{periodText}</span><b class:pos={tot.net >= 0}>{tot.net >= 0 ? '+' : '−'}{cash(Math.abs(tot.net), 0)}</b></button></div>
  {/if}

  {#if err && !data}
    <p class="msg">{err}</p>
  {:else if !data}
    <Skeleton count={8} />
  {:else}
    <UncatBanner n={uncatCount} onopen={() => { const t = base.find((x) => x.uncat); if (t) openOp(t, key); }} />

    {#if view.desktop}
      {#if sel.size}
        <div class="selbar">
          <b>{_t('Выбрано')}: {sel.size}{selSum ? ' · ' + (selSum > 0 ? '+' : '−') + cash(Math.abs(selSum), 0) : ''}</b>
          <button class="btn" onclick={bulkCat}>{_t('Категория')}</button>
          <button class="btn" onclick={bulkRepeat}>{_t('Повторить')}</button>
          <button class="btn" onclick={(e) => exportMenu(e.currentTarget, selOps, _t('выбранные'))}>{_t('Экспорт')}</button>
          <button class="btn red" onclick={() => (delList.length ? (askBulk = true) : say(_t('Банковские операции удалить нельзя')))}>{_t('Удалить')}</button>
          <button class="btn x" aria-label={_t('Снять выбор')} title="Esc" onclick={() => sel.clear()}>✕</button>
        </div>
      {/if}
      <div class="tb" role="table" aria-label={_t('Операции')}>
        <div class="row th" role="row">
          <span class="ck"><input type="checkbox" checked={allSel} indeterminate={sel.size > 0 && !allSel} onchange={toggleAll} aria-label={_t('Выбрать все')} title="⌘/Ctrl+A" /><svg viewBox="0 0 12 12" aria-hidden="true"><path pathLength="1" d="M2.5 6.3 L5 8.6 L9.6 3.6" /></svg><b></b></span>
          {#each COLS as [k, label] (k)}
            <button class="so" class:on={sort.k === k} class:r={k === 'amount'} onclick={() => sortBy(k)}>{label}{#if sort.k === k}<i>{sort.dir < 0 ? '↓' : '↑'}</i>{/if}</button>
          {/each}
        </div>
        {#if sort.k !== 'date'}<button class="reset" onclick={() => (sort = { k: 'date', dir: -1 })}>{_t('Сортировка')}: {COLS.find((c) => c[0] === sort.k)?.[1].toLowerCase()} · {_t('вернуть по дате')}</button>{/if}
        {#each groups as g (g.k)}
          {#if g.title}<div class="row day" role="row"><span></span><span>{g.title}</span><span></span><span></span><b class="r">{g.sum ? (g.sum > 0 ? '+' : '−') + cash(Math.abs(g.sum), 0) : ''}</b></div>{/if}
          {#each g.items as t (t.id)}
            <div class="row ro" class:sel={sel.has(t.id)} class:un={t.uncat} role="row" tabindex="0" use:longpress={(el) => menuOp(el, t)} onclick={(e) => rowClick(e, t)} onkeydown={(e) => { if (e.key === 'Enter') openOp(t, key); else if (e.key === ' ') { e.preventDefault(); pickRow(t, e); } }}>
              <span class="ck"><input type="checkbox" checked={sel.has(t.id)} onclick={(e) => { e.stopPropagation(); pickRow(t, e); }} aria-label={_t('Выбрать')} /><svg viewBox="0 0 12 12" aria-hidden="true"><path pathLength="1" d="M2.5 6.3 L5 8.6 L9.6 3.6" /></svg><b></b></span>
              <span class="nc">{#if t.uncat}<span class="q">?</span>{:else}<OpAvatar icon={t.icon} size={34} name={t.splits ? '' : t.name} cur={t.cur} />{/if}<span class="nm"><b>{t.name}</b><small>{sort.k === 'date' ? hm(t.date) : dm(t.date) + ', ' + hm(t.date)}{t.mono ? _t(' · банк') : ''}</small></span></span>
              <span class="cc"><span class="tag" class:un={t.uncat}>{t.cat}</span></span>
              <span class="ac">{t.acc}</span>
              <span class="r"><span class="am" class:pos={t.v > 0 && t.action !== 'TRANSFER'} class:tr={t.action === 'TRANSFER'}>{amt(t)}</span>{#if t.net != null}<small class="nt">{_t('итого')} {fmt(t.net, t.net % 1 ? 2 : 0)} {t.sym}</small>{/if}</span>
            </div>
          {/each}
        {:else}
          <p class="msg">{q || onlyUncat || nfil ? _t('Ничего не найдено') : per.mode === 'all' ? _t('Операций пока нет') : _t('В этом периоде операций нет')}</p>
        {/each}
      </div>
    {:else}
    {#each groups as g (g.k)}
      <div class="dh"><span>{g.title}</span><b>{g.sum ? (g.sum > 0 ? '+' : '−') + cash(Math.abs(g.sum), 0) : ''}</b></div>
      <div class="cd">
        {#each g.items as t, i (t.id)}
          <SwipeRow id={t.id} norepeat={t.action === 'TRANSFER' && !t.paired} rlabel={t.paired ? _t('Разъединить') : _t('Разделить')} rconfirm={!!t.paired} dlabel={_t('Изменить')} dconfirm={false} dgold full onrepeat={() => (t.paired ? unpair(t) : splitOp(t))} ondelete={() => editOp(t)}>
            <div class="op" class:un={t.uncat} class:top={i > 0} role="button" tabindex="0" use:longpress={(el) => menuOp(el, t)} onclick={() => !sw.id && openOp(t, key)} onkeydown={(e) => e.key === 'Enter' && openOp(t, key)}>
              {#if t.uncat}<span class="q">?</span>{:else}<OpAvatar icon={t.icon} size={38} name={t.splits ? '' : t.name} cur={t.cur} />{/if}
              <div class="nm"><b>{t.name}</b><small>{t.cat}{t.acc ? ' · ' + t.acc : ''}</small></div>
              <span class="ar"><span class="am" class:pos={t.v > 0 && t.action !== 'TRANSFER'} class:tr={t.action === 'TRANSFER'}>{amt(t)}</span>{#if t.net != null}<small class="nt">{_t('итого')} {fmt(t.net, t.net % 1 ? 2 : 0)} {t.sym}</small>{/if}</span>
            </div>
          </SwipeRow>
        {/each}
      </div>
    {:else}
      <p class="msg">{q || onlyUncat || nfil ? _t('Ничего не найдено') : per.mode === 'all' ? _t('Операций пока нет') : _t('В этом периоде операций нет')}</p>
    {/each}
    {/if}
    {#if limit < found.length}<div class="more" bind:this={sentinel}>{_t('Подгружаю ещё…')}</div>{/if}
  {/if}
  {#if busy || work || note}<div class="toast">{work || (busy ? _t('Повторяю…') : note)}</div>{/if}
  {#if askBulk}
    <div class="dbg" role="presentation" onclick={() => (askBulk = false)}>
      <div class="dlg" role="alertdialog" aria-label={_t('Удалить операции')} onclick={(e) => e.stopPropagation()}>
        <p><b>{_t('Удалить')} {delList.length} {delList.length === 1 ? _t('операцию') : delList.length < 5 ? _t('операции') : _t('операций')}?</b>{_t('Вернуть их будет нельзя.')}{#if delList.length < selOps.length} {_t('Банковские')} ({selOps.length - delList.length}) {_t('останутся: их удалить нельзя.')}{/if}</p>
        <div><button onclick={() => (askBulk = false)}>{_t('Отмена')}</button><button class="x" onclick={bulkDelete}>{_t('Удалить')}</button></div>
      </div>
    </div>
  {/if}
  {#if askDel}
    <div class="dbg" role="presentation" onclick={() => (askDel = null)}>
      <div class="dlg" role="alertdialog" aria-label={_t('Удалить операцию')} onclick={(e) => e.stopPropagation()}>
        <p><b>{_t('Удалить операцию?')}</b>{_t('Вернуть её будет нельзя.')}</p>
        <div><button onclick={() => (askDel = null)}>{_t('Отмена')}</button><button class="x" onclick={confirmDel}>{_t('Удалить')}</button></div>
      </div>
    </div>
  {/if}
</section>

<style>
  section { padding: 0 16px calc(110px + var(--safe-b)); }
  .head { display: flex; justify-content: space-between; align-items: flex-end; padding: calc(env(safe-area-inset-top, 0px) + 33px) 4px 12px; }
  .hb { display: flex; gap: 4px; }
  .rf { width: 44px; height: 44px; display: grid; place-items: center; }
  .rf :global(svg) { width: 36px !important; height: 36px !important; padding: 9px; border-radius: 50%; background: var(--fill); color: var(--gold); box-sizing: border-box; transition: transform .4s cubic-bezier(.32, .72, 0, 1), background .3s; }
  .rf.plus :global(svg) { background: linear-gradient(160deg, #EBC77A, #B8862C); color: #fff; padding: 8px; }
  .rf.on :global(svg) { transform: rotate(45deg); background: var(--gold-soft); }
  .rf { position: relative; }
  .bd { position: absolute; top: 0; right: 0; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; background: #1a1206; color: #F0CB82; font-size: 11px; font-weight: 600; font-style: normal; display: grid; place-items: center; }
  .sg { position: relative; z-index: 6; margin-bottom: 10px; }
  .sg label { display: flex; align-items: center; gap: 7px; height: 42px; padding: 0 14px; border-radius: 21px; background: var(--fill); color: var(--muted); transition: box-shadow .25s; }
  .sg label:focus-within { box-shadow: 0 0 0 2px #D9B865; }
  .sg input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; font-size: 16px; color: var(--text); -webkit-user-select: text; user-select: text; }
  .dd { position: absolute; left: 0; right: 0; top: 48px; max-height: 320px; overflow-y: auto; padding: 6px; border-radius: 20px; background: var(--card); box-shadow: 0 12px 34px rgba(0, 0, 0, .2), inset 0 0 0 .5px var(--line); transform-origin: top; overscroll-behavior: contain; }
  .gl { padding: 8px 10px 4px; font-size: 11px; font-weight: 600; letter-spacing: .04em; color: var(--muted); }
  .it { display: flex; align-items: center; gap: 11px; width: 100%; padding: 7px 10px; border-radius: 14px; text-align: left; }
  .it:active { background: var(--gold-soft); }
  .it .lg { display: flex; flex: none; animation: turn .55s cubic-bezier(.3, 1.35, .5, 1) .1s backwards; }
  @keyframes turn { from { transform: perspective(300px) rotateY(-180deg) scale(.7); opacity: 0; } }
  .it .ico { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--gold-soft); color: var(--gold); flex: none; }
  .it .nm { flex: 1; min-width: 0; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .it .ct { font-size: 13px; color: var(--muted); }
  .frow { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
  .addf { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 16px; border: 1.5px dashed var(--gold); color: var(--gold); font-size: 14px; font-weight: 600; transition: background .25s, transform .15s; }
  .addf:active { transform: scale(.95); }
  .addf.on { background: var(--gold-soft); border-style: solid; }
  .addf .cv { display: grid; transition: transform .3s; }
  .addf .cv.up { transform: rotate(180deg); }
  .cap { display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 6px 0 10px; border-radius: 16px; background: linear-gradient(180deg, #F0D18A, #C9963A); color: #1a1206; font-size: 14px; font-weight: 600; white-space: nowrap; }
  .cap.pic { padding-left: 4px; }
  .cap button { display: grid; place-items: center; width: 22px; height: 22px; opacity: .7; }
  .fpwrap { margin-bottom: 0; }
  .sm { margin-top: 8px; }
  .pw { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 6; height: 0; }
  .pill { position: absolute; left: 0; right: 0; top: 12px; display: flex; justify-content: space-between; align-items: center; height: 40px; padding: 0 18px; border-radius: 99px; color: #F4EEDD; font-size: 14px; background: linear-gradient(155deg, #241d10, #0c0c0b 80%); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .45), 0 8px 20px rgba(0, 0, 0, .35); transform: translateY(-16px) scale(.96); opacity: 0; pointer-events: none; transition: transform .3s cubic-bezier(.3, .9, .3, 1), opacity .2s; }
  .pill.on { transform: none; opacity: 1; pointer-events: auto; }
  .pill b { font-size: 15px; font-variant-numeric: tabular-nums; }
  .pill b.pos { color: #30D158; }
  .pb { display: flex; gap: 3px; height: 6px; margin: 9px 3px 0; }
  .pb i { display: block; border-radius: 99px; transition: flex .7s cubic-bezier(.3, .9, .3, 1); }
  .pb .e { background: linear-gradient(90deg, #F4DDA6, #D9A93F); }
  .pb .g { background: #3f8f4f; }
  .sm { position: relative; border-radius: 24px; padding: 12px 14px; color: #F4EEDD; overflow: hidden; background: linear-gradient(155deg, #1d1911, #0c0c0b 70%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .35), inset 0 0 0 .5px rgba(232, 194, 119, .4); }
  .sm::before { content: ""; position: absolute; right: -30px; top: -40px; width: 150px; height: 150px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .28), transparent 66%); pointer-events: none; }
  .sm .r { position: relative; display: flex; gap: 10px; }
  .sm .r div { flex: 1; border-radius: 14px; padding: 8px 11px; background: rgba(255, 255, 255, .05); min-width: 0; }
  .sm span { display: block; font-size: 11.5px; color: #9c9582; }
  .sm b { display: block; font-size: 17px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nt { position: relative; display: flex; justify-content: space-between; align-items: center; margin-top: 9px; padding: 0 3px; font-size: 12.5px; color: #9c9582; }
  .nt b { font-size: 15px; display: inline; }
  .pos { color: var(--pos); }
  @media (prefers-reduced-motion: reduce) { .it .lg { animation: none; } }
  .sm .pos { color: #30D158; }
  .op.un { background: rgba(229, 88, 77, .07); }
  .op.un .nm small { color: #D43D32; font-weight: 600; }
  .dh { position: sticky; top: calc(env(safe-area-inset-top, 0px) + 58px); z-index: 4; display: flex; justify-content: space-between; margin: 0 -16px; padding: 18px 20px 7px; font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; font-variant-numeric: tabular-nums; background: linear-gradient(var(--bg) 72%, transparent); }
  .dh b { text-transform: none; letter-spacing: 0; }
  .cd { background: var(--card); border-radius: 18px; box-shadow: var(--shadow); overflow: hidden; }
  .op { position: relative; display: flex; align-items: center; gap: 11px; padding: 10px 14px; min-height: 56px; }
  .op.top::before { content: ""; position: absolute; top: 0; left: 63px; right: 0; height: .5px; background: var(--line); }
  .q { width: 38px; height: 38px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: #E5584D; font-weight: 700; }
  .nm { flex: 1; min-width: 0; }
  .nm b { display: block; font-size: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm small { display: block; font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .am { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .am.tr { color: var(--text); }
  .ar { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
  .nt { font-size: 12px; font-weight: 600; color: var(--gold); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .msg { text-align: center; color: var(--muted); padding: 40px 0; }
  .more { text-align: center; padding: 18px; font-size: 12.5px; color: var(--muted); }
  .toast { position: fixed; left: 50%; bottom: 120px; transform: translateX(-50%); padding: 9px 16px; border-radius: 99px; background: rgba(30, 28, 20, .92); color: #E8C277; font-size: 13px; z-index: 20; }
  .dbg { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, .55); animation: dfade .2s both; }
  .dlg { width: 270px; border-radius: 18px; overflow: hidden; text-align: center; background: var(--card); box-shadow: 0 20px 60px rgba(0, 0, 0, .5); animation: dpop .28s cubic-bezier(.2, .9, .3, 1.2) both; }
  .dlg p { margin: 0; padding: 20px 18px 16px; font-size: 14px; line-height: 1.4; color: var(--muted); }
  .dlg p b { display: block; font-size: 17px; font-weight: 600; color: var(--text); margin-bottom: 4px; }
  .dlg div { display: flex; border-top: .5px solid var(--line); }
  .dlg button { flex: 1; height: 48px; font-size: 16px; color: #C9A24A; }
  .dlg button + button { border-left: .5px solid var(--line); }
  .dlg button.x { color: #E5484D; font-weight: 600; }

  /* ---------- компьютер: по утверждённому макету */
  .sub { font-size: 13px; color: #9A917B; margin-bottom: 2px; }
  .db { display: flex; align-items: center; gap: 8px; padding-bottom: 4px; }
  .tseg { display: inline-flex; padding: 3px; border-radius: 12px; background: rgba(118,118,128,.24); margin-right: 4px; }
  .tseg button { padding: 7px 16px; border-radius: 9px; font-size: 14px; color: #F4EEDD; }
  .tseg button.on { background: #636366; font-weight: 600; box-shadow: 0 2px 6px rgba(0,0,0,.35); }
  /* шапка: одна карточка, три колонки с мини-графиками */
  .kp3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 4px 0 16px; border-radius: 26px; color: #F4EEDD; overflow: hidden;
    background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); }
  .kp { position: relative; min-width: 0; padding: 16px 22px 14px; }
  .kp + .kp { border-left: .5px solid rgba(232,194,119,.16); }
  .kt { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; color: #9A917B; }
  .kt span { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
  .kt span i { width: 7px; height: 7px; border-radius: 50%; }
  .cg { font-style: normal; font-size: 11.5px; padding: 2px 9px; border-radius: 99px; background: rgba(126,208,138,.1); color: #9BE3A6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .cg.cw { background: rgba(232,194,119,.12); color: #F2D27F; }
  .cg.cr { background: rgba(255,138,126,.1); color: #FF9F93; }
  .kv { margin-top: 4px; font-size: 30px; font-weight: 700; letter-spacing: -.025em; line-height: 1.15; white-space: nowrap; font-variant-numeric: tabular-nums; animation: kup .7s cubic-bezier(.2,.8,.2,1) both; }
  .kv small { font-size: .5em; margin-left: 2px; opacity: .85; }
  .kv.pos { color: #7ED08A; } .kv.neg { color: #FF8A7E; }
  .kv.gt { background: linear-gradient(100deg, #B8892B 0%, #F6E3A1 45%, #FFF6D6 60%, #E8C277 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  @keyframes kup { from { opacity: 0; transform: translateY(6px); } }
  .spk { position: relative; margin-top: 8px; height: 48px; }
  .spk svg { display: block; width: 100%; height: 48px; overflow: visible; }
  .spk path { stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .spk .draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: kdr 1.6s cubic-bezier(.3,.7,.2,1) .3s forwards; }
  @keyframes kdr { to { stroke-dashoffset: 0; } }
  .spk .fade { animation: kfd 1.2s ease .5s both; }
  @keyframes kfd { from { opacity: 0; } }
  .spk .end { position: absolute; left: 100%; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%; animation: kpp 2.2s ease-out 1.6s infinite; }
  @keyframes kpp { 0% { transform: scale(1); } 50% { transform: scale(1.6); opacity: .6; } 100% { transform: scale(1); } }
  .kc2 { margin-top: 6px; font-size: 12px; color: #7D7560; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (prefers-reduced-motion: reduce) { .spk .draw { animation: none; stroke-dashoffset: 0; } .spk .end, .kv { animation: none; } }
  .srow { display: flex; gap: 8px; align-items: flex-start; margin-bottom: 4px; }
  .srow { margin-bottom: 12px; flex-wrap: wrap; } .srow .sg { flex: 1 1 320px; min-width: 0; margin-bottom: 0; }
  .srow .sg label { height: 38px; border-radius: 12px; background: rgba(118,118,128,.24); }
  .srow .sg input { font-size: 14px; }
  @media (min-width: 1024px) {
    .row.day { text-transform: none; letter-spacing: 0; font-size: 12.5px; color: #a99366; }
    .tb { background: #1C1C1E; }
  }
  @media (max-width: 1279px) {
    .tseg button { padding: 7px 11px; }
    .db .btn { padding: 0 13px; }
    .kv { font-size: 24px; } .kp { padding: 14px 16px 12px; } .wd { display: none; }
  }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; font-weight: 600; color: var(--text); background: var(--fill); white-space: nowrap; transition: background .2s, box-shadow .2s; }
  .btn:hover { box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .55); }
  .btn:disabled { opacity: .5; }
  .btn :global(svg) { color: var(--gold); }
  .btn.gold { color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 6px 20px -8px rgba(232, 194, 119, .7), inset 0 1px 0 rgba(255, 255, 255, .6); }
  .btn.red { color: var(--neg); }
  .btn.x { width: 38px; padding: 0; color: var(--muted); }
  .selbar { position: sticky; top: 10px; z-index: 7; display: flex; align-items: center; gap: 8px; margin-top: 14px; padding: 8px 8px 8px 18px; border-radius: 22px;
    background: rgba(40, 32, 16, .82); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .5), 0 10px 28px rgba(0, 0, 0, .35); animation: dpop .25s cubic-bezier(.2, .9, .3, 1.2) both; }
  .selbar b { flex: 1; color: #F0CB82; font-size: 15px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .selbar .btn { color: #F4EEDD; background: rgba(255, 255, 255, .08); }
  .selbar .btn.red { color: #FF8A7E; }
  .tb { margin-top: 14px; border-radius: 22px; background: var(--card); box-shadow: var(--shadow); overflow: hidden; }
  .row { display: grid; grid-template-columns: 46px minmax(0, 2fr) minmax(160px, 1.3fr) minmax(0, 1.1fr) minmax(120px, .9fr); align-items: center; gap: 12px; padding: 0 20px 0 6px; }
  .row > * { min-width: 0; }
  .th { height: 42px; position: sticky; top: 0; z-index: 3; background: var(--card); box-shadow: 0 .5px 0 var(--line); }
  .so { display: inline-flex; align-items: center; gap: 4px; height: 42px; font-size: 11.5px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); text-align: left; }
  .so:hover, .so.on { color: var(--gold); }
  .so.r { justify-content: flex-end; }
  .so i { font-style: normal; }
  .reset { display: block; width: 100%; padding: 8px 20px; text-align: left; font-size: 12.5px; color: var(--gold); background: var(--gold-soft); }
  /* круглые галочки: золотое кольцо, при наведении свечение, выбранная — золотая «жемчужина» с дорисовкой галочки */
  .ck { position: relative; display: grid; place-items: center; }
  .ck input { appearance: none; -webkit-appearance: none; width: 22px; height: 22px; margin: 0; border-radius: 50%; cursor: pointer; outline: 0;
    box-shadow: inset 0 0 0 1.5px rgba(232,194,119,.42); background: radial-gradient(circle at 35% 30%, rgba(255,255,255,.08), rgba(255,255,255,0) 60%); transition: box-shadow .2s, background .2s; }
  .ck input:hover, .ck input:focus-visible { box-shadow: inset 0 0 0 1.5px rgba(246,227,161,.9), 0 0 0 4px rgba(232,194,119,.12), 0 0 14px rgba(232,194,119,.35); }
  .ck input:checked { background: radial-gradient(circle at 35% 28%, #FFF6D6, #F2D27F 35%, #C99A3C 75%, #9C7420);
    box-shadow: 0 0 0 1px rgba(255,236,170,.6), 0 3px 10px -2px rgba(232,194,119,.75), inset 0 1px 0 rgba(255,255,255,.7), inset 0 -2px 3px rgba(110,70,10,.35); }
  .ck input:indeterminate { background: linear-gradient(180deg, #F6E3A1, #C99A3C); box-shadow: 0 0 0 1px rgba(255,236,170,.5), 0 3px 10px -3px rgba(232,194,119,.7); }
  .ck svg { position: absolute; left: 50%; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; pointer-events: none; fill: none; stroke: #2a1d06; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; opacity: 0; }
  .ck svg path { stroke-dasharray: 1; stroke-dashoffset: 1; }
  .ck input:checked + svg { opacity: 1; }
  .ck input:checked + svg path { animation: ckdr .45s cubic-bezier(.3,.7,.2,1) .05s forwards; }
  @keyframes ckdr { to { stroke-dashoffset: 0; } }
  .ck b { position: absolute; left: 50%; top: 50%; width: 32px; height: 32px; margin: -16px 0 0 -16px; border-radius: 50%; pointer-events: none; border: 1.5px solid rgba(246,227,161,.6); opacity: 0; }
  .ck input:checked ~ b { animation: ckpop .9s cubic-bezier(.2,.8,.2,1); }
  @keyframes ckpop { from { transform: scale(.6); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }
  .ck input:indeterminate ~ b { opacity: 1; animation: none; width: 10px; height: 2.5px; margin: -1.25px 0 0 -5px; border: 0; border-radius: 2px; background: #2a1d06; }
  @media (prefers-reduced-motion: reduce) { .ck input:checked + svg path { animation: none; stroke-dashoffset: 0; } .ck input:checked ~ b { animation: none; } }
  .day { padding-top: 16px; padding-bottom: 6px; font-size: 12px; font-weight: 600; color: var(--gold); text-transform: uppercase; letter-spacing: .03em; }
  .day .r { text-align: right; }
  .day b { text-transform: none; letter-spacing: 0; color: var(--muted); font-weight: 600; }
  .row.ro { min-height: 54px; border-top: .5px solid var(--line); cursor: pointer; transition: background .15s; outline: 0; }
  .day + .row.ro { border-top: 0; }
  .row.ro:hover { background: rgba(232, 194, 119, .06); }
  .row.ro:focus-visible { box-shadow: inset 0 0 0 1.5px rgba(232, 194, 119, .6); }
  .row.ro.sel { background: linear-gradient(90deg, rgba(232,194,119,.13), rgba(232,194,119,.04)); box-shadow: inset 3px 0 0 #E8C277; }
  .row.ro.un { background: rgba(229, 88, 77, .06); }
  .nc { display: flex; align-items: center; gap: 12px; }
  .nc .q { width: 34px; height: 34px; }
  .tag { display: inline-block; max-width: 100%; padding: 3px 10px; border-radius: 99px; font-size: 12.5px; background: var(--fill); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .22); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
  .tag.un { color: #E5584D; font-weight: 600; }
  .ac { font-size: 13.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ro .r { display: flex; flex-direction: column; align-items: flex-end; text-align: right; }
  .tb .msg { padding: 40px 0; }
  @keyframes dfade { from { opacity: 0; } }
  @keyframes dpop { from { opacity: 0; transform: scale(.9); } }
</style>
