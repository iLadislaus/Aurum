<script>
  import { _t, MONTHS_CAP } from '../lib/i18n.js';
  // Компьютер: строка фильтров «Операций» по макету — период, счета, категории, сумма. Каждая кнопка открывает свой список
  import { onMount } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import { refresh, peek } from '../lib/cache.svelte.js';
  import { loadOpsMonths } from '../lib/data.js';
  import { per, fl, cal, toggle, customLabel, envOptions, SUMR } from '../lib/opsfilter.svelte.js';
  import { layer } from '../lib/desktop.svelte.js';
  let { accs = [], cats = [] } = $props();

  const FULL = MONTHS_CAP;
  const cy = new Date().getFullYear(), cm = new Date().getMonth();
  let counts = $state(peek('ops.months') ?? {});
  onMount(() => { refresh('ops.months', loadOpsMonths).then((d) => (counts = d)).catch(() => {}); });
  const months = $derived.by(() => {
    const m = { ...counts }; const k = `${cy}-${cm}`; if (!(k in m)) m[k] = 0;
    return Object.keys(m).map((x) => { const [y, mo] = x.split('-').map(Number); return { y, m: mo, n: m[x] }; }).sort((a, b) => b.y - a.y || b.m - a.m);
  });
  const years = $derived.by(() => {
    const m = new Map([[cy, 0]]);
    for (const x of months) m.set(x.y, (m.get(x.y) ?? 0) + x.n);
    return [...m].map(([y, n]) => ({ y, n })).sort((a, b) => b.y - a.y);
  });

  let open = $state(''), cq = $state('');
  $effect(() => { if (!open) return; return layer(30, () => (open = '')); });
  const flip = (k) => { open = open === k ? '' : k; cq = ''; };

  const perLabel = $derived(per.mode === 'month' ? `${FULL[per.m]} ${per.y}` : per.mode === 'year' ? _t('{a} год', { a: per.yr }) : per.mode === 'custom' ? customLabel() : _t('Всё время'));
  const envOpts = $derived(envOptions(cats, accs));
  const envLabel = $derived(!fl.envs.length ? _t('Конверты') : fl.envs.length === 1 ? '✉ ' + (envOpts.find((e) => e.id === fl.envs[0])?.name ?? _t('Конверт')) : _t('Конверты · {a}', { a: fl.envs.length }));
  const accLabel = $derived(!fl.accs.length ? _t('Все счета') : fl.accs.length === 1 ? accs.find((a) => a.id === fl.accs[0])?.name ?? _t('Счёт') : _t('Счета · {a}', { a: fl.accs.length }));
  const catLabel = $derived(!fl.cats.length ? _t('Категории') : fl.cats.length === 1 ? (fl.cats[0] === 'none' ? _t('Без категории') : cats.find((c) => c.id === fl.cats[0])?.name ?? _t('Категория')) : _t('Категории · {a}', { a: fl.cats.length }));
  const sumLabel = $derived(fl.sum >= 0 ? SUMR[fl.sum][0] + ' ₴' : _t('Сумма'));
  const catList = $derived(cats.filter((c) => !cq.trim() || c.name.toLowerCase().includes(cq.trim().toLowerCase())));

  function mode(k) { if (k === 'custom') { open = ''; cal.open = true; return; } per.mode = k; if (k === 'all') open = ''; }
  function pickMonth(x) { per.mode = 'month'; per.y = x.y; per.m = x.m; per.yr = x.y; open = ''; }
  function pickYear(x) { per.mode = 'year'; per.yr = x.y; open = ''; }
</script>

<svelte:window onpointerdown={(e) => { if (open && !e.target.closest?.('.chips')) open = ''; }} />

<div class="chips">
  <div class="cw">
    <button class="ch" class:on={open === 'per'} onclick={() => flip('per')}>{perLabel}<Icon name="chevron" size={13} /></button>
    {#if open === 'per'}
      <div class="pp">
        <div class="seg">
          {#each [['month', _t('Месяц')], ['year', _t('Год')], ['all', _t('Все')], ['custom', _t('Период')]] as [k, t] (k)}<button class:on={per.mode === k} onclick={() => mode(k)}>{t}</button>{/each}
        </div>
        <div class="ls">
          {#if per.mode === 'year'}
            {#each years as x (x.y)}<button class="li" class:on={per.yr === x.y} onclick={() => pickYear(x)}><span>{x.y} {_t('год')}</span><small>{x.n || ''}</small></button>{/each}
          {:else}
            {#each months as x (x.y * 12 + x.m)}<button class="li" class:on={per.mode === 'month' && per.y === x.y && per.m === x.m} onclick={() => pickMonth(x)}><span>{FULL[x.m]} {x.y}</span><small>{x.n || ''}</small></button>{/each}
          {/if}
        </div>
      </div>
    {/if}
  </div>
  <div class="cw">
    <button class="ch" class:set={fl.accs.length} class:on={open === 'acc'} onclick={() => flip('acc')}>{accLabel}<Icon name="chevron" size={13} /></button>
    {#if open === 'acc'}
      <div class="pp">
        <div class="ls">
          <button class="li" class:on={!fl.accs.length} onclick={() => { fl.accs = []; open = ''; }}><span>{_t('Все счета')}</span></button>
          {#each accs as a (a.id)}<button class="li ck" class:on={fl.accs.includes(a.id)} onclick={() => toggle('accs', a.id)}><i>{fl.accs.includes(a.id) ? '✓' : ''}</i><span>{a.name}</span></button>{/each}
        </div>
      </div>
    {/if}
  </div>
  {#if envOpts.length}
  <div class="cw">
    <button class="ch" class:set={fl.envs.length} class:on={open === 'env'} onclick={() => flip('env')}>{envLabel}<Icon name="chevron" size={13} /></button>
    {#if open === 'env'}
      <div class="pp">
        <div class="ls">
          <button class="li" class:on={!fl.envs.length} onclick={() => { fl.envs = []; open = ''; }}><span>{_t('Все конверты')}</span></button>
          {#each envOpts as e (e.id)}<button class="li ck" class:on={fl.envs.includes(e.id)} onclick={() => toggle('envs', e.id)}><i>{fl.envs.includes(e.id) ? '✓' : ''}</i><span>{e.name}</span><small>{e.cats.join(', ')}</small></button>{/each}
        </div>
      </div>
    {/if}
  </div>
  {/if}
  <div class="cw">
    <button class="ch" class:set={fl.cats.length} class:on={open === 'cat'} onclick={() => flip('cat')}>{catLabel}<Icon name="chevron" size={13} /></button>
    {#if open === 'cat'}
      <div class="pp r">
        <label class="cs"><Icon name="search" size={14} /><input placeholder={_t('Найти категорию')} bind:value={cq} /></label>
        <div class="ls">
          {#if !cq.trim()}<button class="li" class:on={!fl.cats.length} onclick={() => { fl.cats = []; open = ''; }}><span>{_t('Все категории')}</span></button>
          <button class="li ck" class:on={fl.cats.includes('none')} onclick={() => toggle('cats', 'none')}><i>{fl.cats.includes('none') ? '✓' : ''}</i><span>{_t('Без категории')}</span></button>{/if}
          {#each catList as c (c.id)}<button class="li ck" class:on={fl.cats.includes(c.id)} onclick={() => toggle('cats', c.id)}><i>{fl.cats.includes(c.id) ? '✓' : ''}</i><span>{c.name}</span><small>{c.type === 'INCOME' ? _t('доход') : ''}</small></button>{/each}
        </div>
      </div>
    {/if}
  </div>
  <div class="cw">
    <button class="ch" class:set={fl.sum >= 0} class:on={open === 'sum'} onclick={() => flip('sum')}>{sumLabel}<Icon name="chevron" size={13} /></button>
    {#if open === 'sum'}
      <div class="pp r">
        <div class="ls">
          <button class="li" class:on={fl.sum < 0} onclick={() => { fl.sum = -1; open = ''; }}><span>{_t('Любая сумма')}</span></button>
          {#each SUMR as s, i (i)}<button class="li" class:on={fl.sum === i} onclick={() => { fl.sum = i; open = ''; }}><span>{s[0]} ₴</span></button>{/each}
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .chips { display: flex; gap: 8px; flex: none; }
  .cw { position: relative; }
  .ch { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px 0 16px; border-radius: 19px; font-size: 14px; font-weight: 500; white-space: nowrap; color: #F4EEDD;
    background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); transition: background .2s; }
  .ch :global(svg) { color: #9A917B; transition: transform .2s; }
  .ch.on :global(svg) { transform: rotate(180deg); }
  .ch:hover, .ch.on { background: rgba(255,255,255,.11); }
  .ch.set { color: #F0CB82; background: rgba(232,194,119,.14); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.55); }
  .pp { position: absolute; left: 0; top: 46px; z-index: 30; width: 260px; padding: 8px; border-radius: 20px; display: flex; flex-direction: column; gap: 8px;
    background: linear-gradient(170deg, #1d1911 0%, #0e0d0b 60%, #090909 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.45), 0 24px 60px rgba(0,0,0,.7); animation: pp .2s cubic-bezier(.2,.9,.3,1.2) both; }
  .pp.r { left: auto; right: 0; }
  @keyframes pp { from { opacity: 0; transform: translateY(-6px) scale(.97); } }
  .seg { display: grid; grid-template-columns: repeat(4, 1fr); padding: 3px; border-radius: 12px; background: rgba(118,118,128,.24); }
  .seg button { padding: 6px 0; border-radius: 9px; font-size: 13px; color: #F4EEDD; }
  .seg button.on { background: #636366; font-weight: 600; box-shadow: 0 2px 6px rgba(0,0,0,.35); }
  .ls { max-height: 340px; overflow-y: auto; display: flex; flex-direction: column; }
  .li { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 10px; border-radius: 12px; text-align: left; font-size: 14px; color: #F4EEDD; }
  .li:hover { background: rgba(232,194,119,.08); }
  .li.on { color: #F0CB82; font-weight: 600; }
  .li span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .li small { font-size: 12px; color: #9A917B; font-weight: 400; }
  .li.ck i { width: 18px; height: 18px; flex: none; border-radius: 6px; display: grid; place-items: center; font-style: normal; font-size: 12px; color: #1a150d; background: rgba(118,118,128,.3); }
  .li.ck.on i { background: linear-gradient(180deg, #F6E3A1, #D9B24C); }
  .cs { display: flex; align-items: center; gap: 7px; height: 34px; padding: 0 10px; border-radius: 11px; background: rgba(118,118,128,.24); color: #9A917B; }
  .cs input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; font-size: 14px; color: #F4EEDD; }
</style>
