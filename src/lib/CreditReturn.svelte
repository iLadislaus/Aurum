<script>
  // «Возврат долга» от того, кто должен мне: кто вернул и сколько списать в валюте долга
  import { untrack } from 'svelte';
  import { _t } from './i18n.js';
  import { loadRates, cachedRates } from './rate.js';
  import { fmt } from './format.js';

  let { credits, uah, who = $bindable(null), value = $bindable('') } = $props();
  const SYM = { UAH: '₴', USD: '$', EUR: '€' };
  let rates = $state(cachedRates()), edited = $state(false);
  loadRates().then((r) => (rates = r)).catch(() => {});

  const cr = $derived(credits.find((c) => c.id === who) ?? null);
  const rate = $derived(!cr ? null : cr.currency === 'UAH' ? 1 : rates?.[cr.currency] ?? null);
  const num = $derived(parseFloat(String(value).replace(',', '.')) || 0);

  $effect(() => { if (!cr && credits.length) who = credits[0].id; });
  // пока сумму не поправили руками, считаем её сами: гривны / курс
  $effect(() => {
    who; // при смене должника считаем заново
    const v = rate && uah > 0 ? String(+(uah / rate).toFixed(2)).replace('.', ',') : '';
    if (!untrack(() => edited)) value = v;
  });
  const pick = (id) => { who = id; edited = false; };
</script>

<div class="cr">
  <div class="ch">{#each credits as c (c.id)}<button type="button" class:on={who === c.id} onclick={() => pick(c.id)}>{c.name} · {SYM[c.currency] ?? c.currency}</button>{/each}</div>
  {#if cr}
    <label><span>{_t('Списать с долга')}, {SYM[cr.currency] ?? cr.currency}</span><input inputmode="decimal" placeholder="0" bind:value oninput={() => (edited = true)} /></label>
    <p>{_t('Долг')}: {fmt(cr.amount, 2)} → {fmt(Math.max(0, cr.amount - num), 2)} {SYM[cr.currency] ?? cr.currency}{#if cr.currency !== 'UAH' && num > 0 && uah > 0} · {_t('Курс')} {fmt(uah / num, 2)}{/if}</p>
  {/if}
</div>

<style>
  .cr { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 16px; background: var(--card); box-shadow: var(--shadow); }
  .ch { display: flex; flex-wrap: wrap; gap: 7px; }
  .ch button { padding: 8px 13px; border-radius: 99px; background: var(--fill); font-size: 14px; }
  .ch button.on { background: linear-gradient(180deg, #F2D58F, #CD9A3A); color: #1a1206; font-weight: 600; }
  label { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 15px; color: var(--muted); }
  input { width: 45%; min-height: 44px; padding: 0 12px; border: 0; border-radius: 12px; background: var(--fill); color: var(--text, inherit); font-size: 18px; font-weight: 600; text-align: right; }
  p { margin: 0; font-size: 12.5px; color: var(--muted); text-align: right; }
</style>
