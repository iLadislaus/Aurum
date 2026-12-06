<script>
  import { onMount } from 'svelte';
  import { nav } from '../lib/nav.svelte.js';
  import { loadHome } from '../lib/data.js';
  import { peek, refresh, put } from '../lib/cache.svelte.js';
  import Icon from '../lib/Icon.svelte';
  import Summary from '../home/Summary.svelte';
  import { openHorizon } from '../lib/horizon.svelte.js';
  import FlowCard from '../home/FlowCard.svelte';
  import RecentOps from '../home/RecentOps.svelte';
  import UncatBanner from '../lib/UncatBanner.svelte';
  import { openOp } from '../lib/opcard.svelte.js';
  import { hb, isOn, openBlocks } from '../lib/homeblocks.svelte.js';
  import { openNewOp } from '../lib/newop.svelte.js';
  import { flyOpen } from '../lib/fly.js';
  import { view } from '../lib/desktop.svelte.js';
  import SpendDonut from '../home/SpendDonut.svelte';
  import WeekBars from '../home/WeekBars.svelte';
  import { fmt } from '../lib/format.js';

  const date = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const month = new Date().toLocaleDateString('ru-RU', { month: 'long' });
  const monthOf = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).replace(/^\d+\s*/, '');
  let d = $derived(peek('home'));
  let err = $state('');
  let shown = $state(false), settled = $state(false);
  // анимация появления блоков — один раз: при перестановке блоки переносятся в DOM и без этого мигали бы
  $effect(() => { if (shown) { const t = setTimeout(() => (settled = true), 1500); return () => clearTimeout(t); } });
  // данные приходят из Supabase; анимации стартуют, когда экран уже нарисован
  onMount(async () => {
    if (d) requestAnimationFrame(() => requestAnimationFrame(() => (shown = true)));
    try { await refresh('home', loadHome); } catch (e) { if (!d) { err = e.message || 'Не удалось загрузить данные'; return; } }
    requestAnimationFrame(() => requestAnimationFrame(() => (shown = true)));
  });
</script>

<section>
  <div class="head rise">
    <div>
      <div class="d">{date}</div>
      <h1 class="large-title">Главная</h1>
    </div>
    {#if view.desktop}
      <div class="hb">
        <button class="btn" onclick={openBlocks}><Icon name="sliders" size={16} />Блоки главной</button>
        <button class="btn gold" onclick={() => openNewOp()}>+ Операция</button>
      </div>
    {:else}
    <div class="hb">
      <button class="rf" aria-label="Блоки главной" onclick={openBlocks}><Icon name="sliders" size={20} /></button>
      <button class="rf plus" aria-label="Новая операция" onclick={(e) => flyOpen(e, () => openNewOp())}><Icon name="plus" size={20} /></button>
    </div>
    {/if}
  </div>

  {#if err}
    <p class="msg">{err}</p>
  {:else if !d}
    <p class="msg">Загружаю…</p>
  {:else if view.desktop}
  <!-- компьютер: сетка карточек по утверждённому макету -->
  <div class="dg">
    {#if isOn('balance')}<div class="bl c5 rise" style="--i:1"><Summary d={d} {shown} {month} onaccounts={() => (nav.tab = 'accounts')} onbudget={() => (nav.tab = 'budget')} onhorizon={openHorizon} /></div>{/if}
    {#if isOn('flow')}<div class="bl rise" class:c7={isOn('balance')} class:c12={!isOn('balance')} style="--i:2"><FlowCard months={d.months} {shown} wide /></div>{/if}
    {#if isOn('recent')}
      <div class="bl c4 col rc rise" style="--i:3">
        <div class="sh"><h2>Последние операции</h2><button class="all" onclick={() => (nav.tab = 'ops')}>Все</button></div>
        <UncatBanner n={d.uncat?.n ?? 0} onopen={() => { if (!d.uncat?.first) return; put('ops.uncat', { ops: [d.uncat.first] }); openOp(d.uncat.first, 'ops.uncat'); }} />
        <div class="fill"><RecentOps rows={d.recent} {shown} /></div>
      </div>
    {/if}
    <div class="bl col rise" class:c4={isOn('recent')} class:c6={!isOn('recent')} style="--i:4">
      <div class="sh"><h2>Траты {monthOf}</h2><span class="mu">{fmt((d.top ?? []).reduce((s, x) => s + x.v, 0))} ₴</span></div>
      <div class="fill"><SpendDonut top={d.top ?? []} {shown} /></div>
    </div>
    <div class="bl col rise" class:c4={isOn('recent')} class:c6={!isOn('recent')} style="--i:5">
      <div class="sh"><h2>По дням недели</h2><span class="mu" title="за последние 12 недель">в среднем</span></div>
      <div class="fill"><WeekBars week={d.week ?? []} {shown} /></div>
    </div>
  </div>
  {:else}
  <div class="blocks">
    {#each hb.list as bl, i (bl.id)}
      {#if bl.on}
        <div class:rise={!settled} class:bal={bl.id === 'balance'} style="--i:{Math.min(i + 1, 5)}">
          {#if bl.id === 'balance'}
            <Summary d={d} {shown} {month} onaccounts={() => (nav.tab = 'accounts')} onbudget={() => (nav.tab = 'budget')} onhorizon={openHorizon} />
          {:else if bl.id === 'flow'}
            <div class="sh"><h2>Денежный поток</h2></div>
            <FlowCard months={d.months} {shown} />
          {:else}
            <div class="sh"><h2>Последние операции</h2><button class="all" onclick={() => (nav.tab = 'ops')}>Все</button></div>
            <UncatBanner n={d.uncat?.n ?? 0} onopen={() => { if (!d.uncat?.first) return; put('ops.uncat', { ops: [d.uncat.first] }); openOp(d.uncat.first, 'ops.uncat'); }} />
            <RecentOps rows={d.recent} {shown} />
          {/if}
        </div>
      {/if}
    {/each}
  </div>
  {/if}
</section>

<style>
  section { padding: 0 16px calc(110px + var(--safe-b)); }
  .head { display: flex; justify-content: space-between; align-items: flex-end; padding: calc(env(safe-area-inset-top, 0px) + 33px) 4px 14px; }
  .d { font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
  .hb { display: flex; gap: 4px; }
  .rf { width: 44px; height: 44px; display: grid; place-items: center; }
  .rf :global(svg) { width: 36px !important; height: 36px !important; padding: 9px; border-radius: 50%; background: var(--fill); color: var(--gold); box-sizing: border-box; }
  .rf.plus :global(svg) { background: linear-gradient(160deg, #EBC77A, #B8862C); color: #fff; padding: 8px; }
  .sh { display: flex; justify-content: space-between; align-items: baseline; margin: 26px 4px 8px; }
  .blocks > :first-child .sh { margin-top: 8px; }
  /* у карточки баланса нет заголовка, поэтому отступ между блоками задаём ей самой */
  .bal { margin-top: 26px; }
  .blocks > .bal:first-child { margin-top: 0; }
  .sh h2 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: .35px; }
  .all { font-size: 15px; color: var(--gold); min-height: 28px; }
  .msg { text-align: center; color: var(--muted); padding: 40px 0; }
  /* компьютер */
  .btn { display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; font-weight: 500;
    background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); color: #F4EEDD; }
  .btn :global(svg) { color: #E8C277; }
  .btn.gold { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; font-weight: 700; box-shadow: 0 6px 20px -6px rgba(232,194,119,.6), inset 0 1px 0 rgba(255,255,255,.6); }
  .hb:has(.btn) { gap: 10px; align-self: flex-end; }
  .dg { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px; align-items: stretch; }
  .c4 { grid-column: span 4; } .c5 { grid-column: span 5; } .c6 { grid-column: span 6; } .c7 { grid-column: span 7; } .c12 { grid-column: 1 / -1; }
  .bl { min-width: 0; }
  .col { display: flex; flex-direction: column; }
  .col .sh { margin: 4px 6px 10px; }
  .col .sh .mu { font-size: 13px; color: var(--muted); }
  .fill { flex: 1; display: flex; flex-direction: column; }
  .fill > :global(*) { flex: 1; }
  /* на 13″ три карточки в ряд слишком узкие: операции во всю ширину, графики по половине */
  @media (max-width: 1279px) {
    .c5, .c7 { grid-column: 1 / -1; }
    .col.c4 { grid-column: span 6; } .rc.c4 { grid-column: 1 / -1; }
  }
</style>
