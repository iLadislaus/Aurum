<script>
  import { _t } from './i18n.js';
  // Окно выбора категории: поиск и список категорий нужного вида (расходы или доходы)
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';
  import { cp, closeCatPick } from './catpick.svelte.js';
  import { loadCategories } from './data.js';
  import { peek, refresh } from './cache.svelte.js';

  let cats = $state(peek('cats')?.list ?? []);
  let q = $state('');
  $effect(() => { if (cp.open) { q = ''; refresh('cats', loadCategories).then((d) => (cats = d.list)).catch(() => {}); } });
  let list = $derived(cats.filter((c) => c.type === cp.type && !c.debt && !/^(uncategorized|без категор)/i.test(c.name) && c.name.toLowerCase().includes(q.trim().toLowerCase())));
  function pick(c) { const f = cp.pick; closeCatPick(); f?.(c); }
</script>

<Sheet open={cp.open} onclose={closeCatPick} title={_t('Категория')} sub={cp.n ? _t('для {a} {b}', { a: cp.n, b: cp.n === 1 ? _t('операции') : _t('операций') }) : ''} z={59}>
  <label class="srch"><Icon name="search" size={16} /><input type="search" placeholder={_t('Найти категорию')} autocomplete="off" bind:value={q} /></label>
  <div class="grid">
    {#each list as c (c.id)}
      <button onclick={() => pick(c)}><span class="ic"><Icon name={c.icon} size={18} /></span><span class="nm">{c.name}</span></button>
    {:else}
      <p class="mu">{_t('Ничего не найдено')}</p>
    {/each}
  </div>
</Sheet>

<style>
  .srch { display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 14px; margin-bottom: 12px; border-radius: 20px; background: var(--fill); color: var(--muted); }
  .srch:focus-within { box-shadow: 0 0 0 2px #D9B865; }
  .srch input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; font-size: 15px; color: var(--text); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .grid button { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 9px 12px; border-radius: 15px; background: var(--card); text-align: left; transition: background .2s, box-shadow .2s; }
  .grid button:hover { box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .55); background: var(--gold-soft); }
  .ic { width: 34px; height: 34px; flex: none; border-radius: 50%; display: grid; place-items: center; color: var(--gold); background: var(--gold-soft); }
  .nm { min-width: 0; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mu { grid-column: 1 / -1; text-align: center; color: var(--muted); }
</style>
