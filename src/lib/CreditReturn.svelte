<script>
  // Строка «долг → списать»: сумма в валюте долга по курсу, её можно поправить
  import { untrack } from 'svelte';
  import { _t } from './i18n.js';
  import { loadRates, cachedRates } from './rate.js';
  import { fmt } from './format.js';

  let { credits, uah, who = $bindable(null), value = $bindable(''), busy = false, onsubmit = null } = $props();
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
  {#if credits.length > 1}<div class="ch">{#each credits as c (c.id)}<button type="button" class:on={who === c.id} onclick={() => pick(c.id)}>{c.name}</button>{/each}</div>{/if}
  {#if cr}
    <div class="ln">
      <span>{_t('Долг')} {cr.name}, {fmt(cr.amount, cr.amount % 1 ? 2 : 0)} {SYM[cr.currency] ?? cr.currency}</span>
      <input inputmode="decimal" placeholder="0" aria-label={_t('Списать с долга')} bind:value oninput={() => (edited = true)} />
      {#if onsubmit}<button type="button" class="go" disabled={busy || !(num > 0)} onclick={onsubmit}>{_t('Списать')}</button>{/if}
    </div>
  {/if}
</div>

<style>
  .cr { display: flex; flex-direction: column; gap: 10px; padding: 9px 12px 9px 16px; border-radius: 16px; background: var(--card); box-shadow: var(--shadow); }
  .ch { display: flex; flex-wrap: wrap; gap: 7px; }
  .ch button { padding: 7px 12px; border-radius: 99px; background: var(--fill); font-size: 13.5px; }
  .ch button.on { background: linear-gradient(180deg, #F2D58F, #CD9A3A); color: #1a1206; font-weight: 600; }
  .ln { display: flex; align-items: center; gap: 8px; font-size: 15px; }
  .ln span { flex: 1; min-width: 0; color: var(--muted); }
  input { width: 84px; min-height: 38px; padding: 0 10px; border: 0; border-radius: 10px; background: var(--fill); color: inherit; font-size: 16px; font-weight: 600; text-align: right; }
  .go { min-height: 38px; padding: 0 14px; border-radius: 99px; background: linear-gradient(180deg, #F2D58F, #CD9A3A); color: #1a1206; font-weight: 600; font-size: 14px; flex: none; }
  .go:disabled { opacity: .5; }
</style>
