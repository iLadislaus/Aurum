<script>
  // Окно «Что в каком конверте»: каждый конверт с суммой и его категориями расходов, внизу — категории без конверта (платятся из Банка)
  import { _t } from '../lib/i18n.js';
  import { cash } from '../lib/format.js';
  import { peek, refresh } from '../lib/cache.svelte.js';
  import { loadCategories, UNCAT } from '../lib/data.js';
  import Sheet from '../lib/Sheet.svelte';
  import { ei, closeEnvInfo } from '../lib/envinfo.svelte.js';

  const open = $derived(ei.open), envs = $derived(ei.envs);
  let live = $state(null);
  $effect(() => { if (open) refresh('cats', loadCategories).then((d) => (live = d)).catch(() => {}); });
  const exp = $derived(((live ?? peek('cats'))?.list ?? []).filter((c) => c.type === 'EXPENSE' && !UNCAT.test(c.raw ?? c.name)));
  const ids = $derived(new Set(envs.map((e) => e.id)));
  const groups = $derived(envs.map((e) => ({ ...e, cats: exp.filter((c) => c.env === e.id) })));
  const bank = $derived(exp.filter((c) => c.env == null || !ids.has(c.env)));
</script>

<Sheet {open} onclose={closeEnvInfo} fit wide title={_t('Что в каком конверте')} z={60}>
  <p class="sub">{_t('Категории расходов и конверт, из которого они оплачиваются')}</p>
  {#each groups as g (g.id)}
    <div class="er">
      <div class="eh"><span class="ic">✉</span><b>{g.name}</b><span class="am">{cash(g.balance, 0)}</span></div>
      <div class="chips">{#each g.cats as c (c.id)}<span>{c.name}</span>{:else}<em>{_t('нет категорий')}</em>{/each}</div>
    </div>
  {/each}
  {#if bank.length}
    <div class="er bk">
      <div class="eh"><span class="ic">₴</span><b>{_t('Банк')}</b><span class="am mu">{_t('без конверта')}</span></div>
      <div class="chips">{#each bank as c (c.id)}<span>{c.name}</span>{/each}</div>
      <div class="hint">{_t('Эти категории платятся сразу с карты или из Банка, заранее не копятся.')}</div>
    </div>
  {/if}
  <p class="ft">{_t('Поменять конверт у категории: Бюджет → Категории')}</p>
</Sheet>

<style>
  .sub { margin: 0 4px 12px; font-size: 13px; color: var(--muted); }
  .er { padding: 11px 12px; border-radius: 16px; background: var(--card); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.18); margin-bottom: 8px; }
  .eh { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .eh b { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .am { font-size: 14px; font-weight: 600; color: #E8C277; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .am.mu { color: var(--muted); font-weight: 500; font-size: 12.5px; }
  .ic { width: 26px; height: 26px; border-radius: 8px; flex: none; display: grid; place-items: center; font-size: 13px; color: #1a150d; background: linear-gradient(160deg, #EBC77A, #B8862C); }
  .bk .ic { background: linear-gradient(160deg, #cfc8b3, #7D7560); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 0 36px; }
  .chips span { padding: 3px 10px; border-radius: 99px; font-size: 12.5px; background: rgba(232,194,119,.12); color: var(--text); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.28); white-space: nowrap; }
  .chips em { font-style: normal; font-size: 12.5px; color: var(--muted); }
  .bk .chips span { background: var(--fill); box-shadow: inset 0 0 0 .5px var(--line); }
  .hint { margin: 8px 0 0 36px; font-size: 12px; color: var(--muted); }
  .ft { margin: 4px 0 6px; text-align: center; font-size: 12px; color: var(--muted); }
  @media (min-width: 1024px) {
    .er { display: grid; grid-template-columns: 250px minmax(0, 1fr); align-items: center; gap: 6px 14px; padding: 10px 14px; margin-bottom: 6px; }
    .chips { margin: 0; }
    .hint { grid-column: 2; margin: 0; }
    .eh .am { margin-right: 6px; }
  }
</style>
