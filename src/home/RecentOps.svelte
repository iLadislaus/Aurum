<script>
  import { _t, LOC } from '../lib/i18n.js';
  import { untrack } from 'svelte';
  import OpAvatar from '../lib/OpAvatar.svelte';
  import { fmt } from '../lib/format.js';
  import { put, peek } from '../lib/cache.svelte.js';
  import SwipeRow from '../lib/SwipeRow.svelte';
  import { sw } from '../lib/swipe.svelte.js';
  import { longpress } from '../lib/longpress.js';
  import { openCtx } from '../lib/ctxmenu.svelte.js';
  import { deleteOp, repeatOp, clearSplits, unmergeOp } from '../lib/data.js';
  import { openNewOp } from '../lib/newop.svelte.js';
  import ConfirmDel from '../lib/ConfirmDel.svelte';
  import { prefetchAll } from '../lib/prefetch.js';
  import { openOp } from '../lib/opcard.svelte.js';
  let { rows, shown } = $props();
  const KEY = 'ops.recent';
  // карточка операции берёт свежую версию из кэша — кладём туда пятёрку с Главной
  $effect(() => { const r = rows; untrack(() => put(KEY, { ops: r })); });
  let err = $state('');
  // те же жесты, что в списке операций: вправо — разделить, влево — изменить, долгое нажатие — меню
  let askDel = $state(null);
  async function confirmDel() {
    const t = askDel; askDel = null;
    if (!t || t.mono) return;
    const old = peek('home');
    if (old) put('home', { ...old, recent: old.recent.filter((x) => x.id !== t.id) });
    try { await deleteOp(t.id); prefetchAll(true); }
    catch (e) { if (old) put('home', old); err = e.message || _t('Не удалось удалить'); }
  }
  async function repeat(t) {
    if (t.mono) return;
    try { await repeatOp(t); prefetchAll(true); }
    catch (e) { err = e.message || _t('Не удалось повторить'); }
  }
  async function unsplit(t) {
    try { await clearSplits(t.id); prefetchAll(true); }
    catch (e) { err = e.message || _t('Не удалось убрать разделение'); }
  }
  async function unpair(t) {
    try { await unmergeOp(t); prefetchAll(true); } catch (e) { err = e.message || _t('Не удалось разъединить'); }
  }
  const editOp = (t) => (t.mono ? openOp(t, KEY) : openNewOp(t));
  const splitOp = (t) => openOp(t, KEY, 'split');
  const menu = (el, t) => openCtx(el, [
    { t: _t('Изменить'), icon: 'pen', run: () => editOp(t) },
    ...(t.paired ? [{ t: _t('Разъединить'), icon: 'close', run: () => unpair(t) }] : []),
    ...(t.action !== 'TRANSFER' ? [{ t: _t('Разделить'), icon: 'split', run: () => splitOp(t) }] : []),
    ...(t.splits ? [{ t: _t('Убрать разделение'), icon: 'close', run: () => unsplit(t) }] : []),
    ...(!t.mono ? [...(!t.splits ? [{ t: _t('Повторить'), icon: 'copy', run: () => repeat(t) }] : []), { t: _t('Удалить'), icon: 'trash', danger: true, sep: true, run: () => (askDel = t) }] : [])
  ]);
  const sgn = (t) => (t.action === 'TRANSFER' ? '' : t.v > 0 ? '+' : '−');
  const amt = (t) => sgn(t) + fmt(Math.abs(t.action === 'TRANSFER' ? t.amount : t.v), t.foreign ? 2 : Math.abs(t.amount) % 1 ? 2 : 0) + ' ' + t.sym;
  const when = (iso) => {
    const k = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });
    const diff = Math.round((new Date(k(new Date())) - new Date(k(new Date(iso)))) / 86400000);
    return diff <= 0 ? _t('сегодня') : diff === 1 ? _t('вчера') : new Date(iso).toLocaleDateString(LOC, { day: 'numeric', month: 'long', timeZone: 'Europe/Kyiv' });
  };
</script>

<div class="grp" class:in={shown}>
  {#each rows as t, i (t.id)}
    <SwipeRow id={t.id} norepeat={t.action === 'TRANSFER' && !t.paired} rlabel={t.paired ? _t('Разъединить') : _t('Разделить')} rconfirm={!!t.paired} dlabel={_t('Изменить')} dconfirm={false} dgold full onrepeat={() => (t.paired ? unpair(t) : splitOp(t))} ondelete={() => editOp(t)}>
    <div class="op" class:un={t.uncat} class:top={i > 0} role="button" tabindex="0" use:longpress={(el) => menu(el, t)} onclick={() => !sw.id && openOp(t, KEY)} onkeydown={(e) => e.key === 'Enter' && openOp(t, KEY)}>
      {#if t.uncat}<span class="q">?</span>{:else}<OpAvatar icon={t.icon} size={38} name={t.splits ? '' : t.name} cur={t.cur} />{/if}
      <div class="nm"><b>{t.name}</b><small>{t.cat}{t.acc ? ' · ' + t.acc : ''} · {when(t.date)}</small></div>
      <span class="am" class:pos={t.v > 0 && t.action !== 'TRANSFER'}>{amt(t)}</span>
    </div>
    </SwipeRow>
  {:else}
    <div class="empty">{_t('Операций пока нет')}</div>
  {/each}
</div>
{#if err}<p class="er">{err}</p>{/if}
<ConfirmDel open={!!askDel} onyes={confirmDel} onno={() => (askDel = null)} />

<style>
  .op.un { background: rgba(229, 88, 77, .07); }
  .op.un .nm small { color: #D43D32; font-weight: 600; }
  .grp { background: var(--card); border-radius: 18px; box-shadow: var(--shadow); overflow: hidden; opacity: 0; transform: translateY(10px); transition: opacity .6s, transform .6s; }
  .grp.in { opacity: 1; transform: none; }
  .op { position: relative; display: flex; align-items: center; gap: 11px; padding: 10px 14px; min-height: 56px; cursor: pointer; }
  .op.top::before { content: ""; position: absolute; top: 0; left: 63px; right: 0; height: .5px; background: var(--line); }
  .q { width: 38px; height: 38px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: #E5584D; font-weight: 700; }
  .nm { flex: 1; min-width: 0; }
  .nm b { display: block; font-size: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm small { display: block; font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .am { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .am.pos { color: var(--pos); }
  .er { margin: 8px 4px 0; font-size: 13px; color: #E5584D; text-align: center; }
  .empty { padding: 18px 16px; color: var(--muted); text-align: center; }
  @media (min-width: 1024px) { .grp { flex: 1; border-radius: 22px; } }
</style>
