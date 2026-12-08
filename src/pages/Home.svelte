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
  import { untrack } from 'svelte';
  import { bd, openCatOps } from '../lib/budget.svelte.js';
  import { loadBudgetMonth, monthKey } from '../lib/budget.js';

  const date = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const month = new Date().toLocaleDateString('ru-RU', { month: 'long' });
  const monthOf = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).replace(/^\d+\s*/, '');
  let d = $derived(peek('home'));
  let err = $state('');
  let shown = $state(false), settled = $state(false);
  // анимация появления блоков — один раз: при перестановке блоки переносятся в DOM и без этого мигали бы
  $effect(() => { if (shown) { const t = setTimeout(() => (settled = true), 1500); return () => clearTimeout(t); } });
  // «Лимиты месяца» на компьютере: план и факт по категориям из бюджета текущего месяца
  const nowD = new Date();
  const ym = nowD.getFullYear() * 12 + nowD.getMonth();
  const mk = monthKey(nowD.getFullYear(), nowD.getMonth());
  const T = nowD.getDate() / new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0).getDate();
  $effect(() => { if (!view.desktop) return; peek('home'); untrack(() => loadBudgetMonth(mk).then((v) => (bd[mk] = v)).catch(() => {})); });
  const lim = $derived.by(() => {
    const b = bd[mk];
    if (!b) return null;
    const l = b.cats.filter((c) => !c.income && !c.debt && c.plan > 0).map((c) => {
      // исчерпанным считаем и ровно достигнутый лимит
      const u = c.fact / c.plan, over = c.fact >= c.plan, fast = !over && c.mode !== 'lump' && u > T + .1;
      return { c, u, over, fast, left: c.plan - c.fact };
    });
    return { rows: [...l].sort((a, b) => (b.over - a.over) || (b.fast - a.fast) || b.c.plan - a.c.plan).slice(0, 6), ok: l.filter((x) => !x.over && !x.fast).length, fast: l.filter((x) => x.fast).length, over: l.filter((x) => x.over).length };
  });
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
  <!-- компьютер: сетка карточек по утверждённому макету «Главная v2» -->
  {@const r3 = isOn('recent')}
  <div class="dg">
    {#if isOn('balance')}<div class="bl c5 bal2 rise" style="--i:1"><Summary d={d} {shown} {month} onaccounts={() => (nav.tab = 'accounts')} onbudget={() => (nav.tab = 'budget')} onhorizon={openHorizon} /></div>{/if}
    {#if isOn('flow')}<div class="bl rise" class:c7={isOn('balance')} class:c12={!isOn('balance')} style="--i:2"><FlowCard months={d.months} {shown} wide /></div>{/if}
    {#if r3}
      <div class="lx c4 col rc rise" style="--i:3">
        <div class="hs"><h2>Последние операции</h2><button class="all" onclick={() => (nav.tab = 'ops')}>Все</button></div>
        <UncatBanner n={d.uncat?.n ?? 0} onopen={() => { if (!d.uncat?.first) return; put('ops.uncat', { ops: [d.uncat.first] }); openOp(d.uncat.first, 'ops.uncat'); }} />
        <div class="rcx"><RecentOps rows={d.recent} {shown} /></div>
      </div>
    {/if}
    <div class="lx col rise" class:c4={r3} class:c6={!r3} style="--i:4">
      <div class="hs"><h2>Лимиты {monthOf}</h2><span class="mu">прошло {Math.round(T * 100)}% месяца</span></div>
      {#if !lim}
        <p class="em">Загружаю…</p>
      {:else if !lim.rows.length}
        <div class="em"><p>План на месяц ещё не задан</p><button class="btn gold" onclick={() => (nav.tab = 'budget')}>Открыть бюджет</button></div>
      {:else}
        <div class="lim">
          {#each lim.rows as x, i (x.c.id)}
            <button class="lr" onclick={() => openCatOps(x.c, ym)}>
              <span class="ci"><Icon name={x.c.icon} size={14} /></span>
              <span class="nm">{x.c.name}</span>
              <span class="rt"><b class:neg={x.over} class:warn={x.fast} class:pos={!x.over && !x.fast}>{fmt(x.c.fact)} ₴</b> <span class="mu">из {fmt(x.c.plan)}</span></span>
              <span class="br"><i class:ov={x.over} class:fs={x.fast} style:width="{Math.min(100, x.u * 100)}%" style:animation-delay="{.2 + i * .06}s"></i><em style:left="{T * 100}%"></em></span>
              <span class="sub"><span>{Math.round(x.u * 100)}% лимита</span><span>{x.left > 0 ? 'осталось ' + fmt(x.left) + ' ₴' : x.left < 0 ? 'сверх на ' + fmt(-x.left) + ' ₴' : 'лимит исчерпан'}</span></span>
            </button>
          {/each}
        </div>
        <div class="lsum"><div><span>В пределах</span><b class="pos">{lim.ok} кат.</b></div><div><span>Быстрее плана</span><b class="warn">{lim.fast} кат.</b></div><div><span>Исчерпано</span><b class:neg={lim.over > 0}>{lim.over} кат.</b></div></div>
      {/if}
    </div>
    <div class="stack" class:c4={r3} class:c6={!r3}>
      <div class="lx mini rise" style="--i:5">
        <div class="hs"><h2>Траты {monthOf}</h2><span class="mu">{fmt((d.top ?? []).reduce((s, x) => s + x.v, 0))} ₴</span></div>
        <SpendDonut top={d.top ?? []} {shown} compact />
      </div>
      <div class="lx mini rise" style="--i:6">
        <div class="hs"><h2>По дням недели</h2><span class="mu" title="за последние 12 недель">в среднем</span></div>
        <WeekBars week={d.week ?? []} {shown} compact />
      </div>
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
            <RecentOps rows={d.recent.slice(0, 5)} {shown} />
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
  .dg { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; align-items: stretch; }
  .c4 { grid-column: span 4; min-width: 0; } .c5 { grid-column: span 5; min-width: 0; } .c6 { grid-column: span 6; min-width: 0; } .c7 { grid-column: span 7; min-width: 0; } .c12 { grid-column: 1 / -1; }
  .bl { min-width: 0; }
  .col { display: flex; flex-direction: column; }
  /* карточка баланса тянется на всю высоту ряда, средняя часть забирает остаток — без пустого низа */
  .bal2 { display: flex; } .bal2 > :global(.cd) { flex: 1; display: flex; flex-direction: column; } .bal2 :global(.bud) { flex: 1; }
  /* верхний ряд ниже (просьба владельца 2026-12-08): ширина та же, высоту задают более плотные отступы и график поменьше */
  .bal2 :global(.s.top) { padding-top: 30px; padding-bottom: 12px; }
  .bal2 :global(.sum) { font-size: 38px; }
  .bal2 :global(.s:not(.hz)) { padding-top: 10px; padding-bottom: 10px; }
  .dg :global(.grp.wide .cv) { min-height: 150px; }
  .dg :global(.grp.wide .top) { padding-top: 14px; }
  .dg :global(.grp.wide .tri > div) { padding-top: 8px; padding-bottom: 8px; }
  .lx { position: relative; border-radius: 26px; padding: 16px 20px 18px; color: #F4EEDD; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); }
  .hs { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
  .hs h2 { margin: 0; font-size: 16px; font-weight: 600; white-space: nowrap; }
  .hs .mu, .lx .mu { font-size: 12.5px; color: #9A917B; white-space: nowrap; }
  .hs .all { font-size: 14px; color: #E8C277; min-height: 0; }
  .neg { color: #FF8A7E !important; } .pos { color: #7ED08A; } .warn { color: #F6C979; }
  /* последние операции внутри карточки: без своей подложки, строки плотнее */
  .rcx { flex: 1; display: flex; flex-direction: column; margin: 0 -8px; }
  .rcx :global(.grp) { background: none; box-shadow: none; border-radius: 0; }
  .rcx :global(.sr .c) { background: none; } .rcx :global(.sr .a) { display: none; }
  .rcx :global(.op) { min-height: 0; padding: 6px 8px; border-radius: 12px; }
  .rcx :global(.op:hover) { background: rgba(232,194,119,.05); }
  .rcx :global(.op.top::before) { left: 57px; right: 8px; background: rgba(255,255,255,.06); }
  .rcx :global(.nm b) { font-size: 14px; } .rcx :global(.am) { font-size: 14px; }
  /* лимиты месяца */
  .lim { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
  .lr { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; column-gap: 10px; row-gap: 5px; align-items: center; width: 100%; text-align: left; color: inherit; border-radius: 10px; }
  .lr:hover .nm { color: #F6E3A1; }
  .ci { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; color: #F0CB82; background: rgba(240,203,130,.14); grid-row: span 2; }
  .nm { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color .15s; }
  .rt { font-size: 12.5px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .br { grid-column: 2 / -1; height: 6px; border-radius: 99px; background: rgba(255,255,255,.07); position: relative; }
  .br i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg, #F4DDA6, #D9A93F); transform-origin: left; animation: gx 1s cubic-bezier(.2,.8,.2,1) both; }
  .br i.fs { background: linear-gradient(90deg, #F6C979, #E0913A); } .br i.ov { background: linear-gradient(90deg, #E27D6E, #B4574A); }
  .sub { grid-column: 2 / -1; display: flex; justify-content: space-between; gap: 8px; margin-top: -2px; font-size: 11.5px; color: #7D7560; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .br em { position: absolute; top: -2px; bottom: -2px; width: 2px; margin-left: -1px; border-radius: 2px; background: #F4EEDD; opacity: .55; }
  @keyframes gx { from { transform: scaleX(0); } }
  .lsum { display: flex; gap: 8px; margin-top: 14px; }
  .lsum div { flex: 1; min-width: 0; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,.04); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.14); }
  .lsum span { display: block; font-size: 11px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .lsum b { font-size: 14px; white-space: nowrap; }
  .em { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; margin: 0; color: #9A917B; font-size: 14px; }
  .em p { margin: 0; }
  .stack { display: flex; flex-direction: column; gap: 16px; }
  .mini { flex: 1; display: flex; flex-direction: column; }
  .stack > .mini:first-child { flex: none; }
  .mini > :global(.cd) { flex: 1; }
  @media (max-width: 1279px) {
    .c5, .c7 { grid-column: 1 / -1; }
    .lx.c4 { grid-column: span 6; }
    .stack.c4, .stack.c6 { grid-column: 1 / -1; flex-direction: row; } .stack .mini { flex: 1 1 0; min-width: 0; }
    .stack > .mini:first-child { flex: 1 1 0; }
    .lsum div { padding: 7px 8px; } .lsum span { font-size: 10.5px; }
  }
</style>
