<script>
  // «План на месяц» на компьютере: рядом с полем плана — план и факт прошлого месяца, среднее за год и тренд.
  // Нажатие на любую из этих цифр ставит её в план; «Заполнить всё» делает то же сразу для всех строк.
  // Накопления в конвертах в план не входят — остаток конверта виден под названием категории
  import { onMount, onDestroy } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import PlanHead from '../lib/PlanHead.svelte';
  import { planRing } from '../lib/planring.js';
  import { bg, closePlan } from '../lib/budget.svelte.js';
  import { loadBudgetCats, loadPlan, savePlan, monthKey } from '../lib/budget.js';
  import { loadReportData } from '../lib/analytics.js';
  import { pivot } from '../lib/books.js';
  import { ymOf, ymStart, ymEnd, dayKey, MON } from '../lib/report.js';
  import { refresh, peek } from '../lib/cache.svelte.js';
  import { layer } from '../lib/desktop.svelte.js';
  import { fmt } from '../lib/format.js';

  const FULL = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
  const ym = bg.ym;
  const month = monthKey(Math.floor(ym / 12), ym % 12);
  const pv = ym - 1;
  const d = $derived(peek('bcats'));

  let txt = $state({}), ids = $state({}), prev = $state({}), busy = $state(false), err = $state(''), mode = $state('');
  let hist = $state.raw(null);

  const off = layer(20, closePlan);
  onDestroy(off);
  onMount(async () => {
    refresh('bcats', loadBudgetCats, true).catch(() => {});
    try {
      const r = await loadPlan(month);
      const t = {}; for (const [k, v] of Object.entries(r.plan)) t[k] = v ? fmt(v) : '';
      txt = t; ids = r.ids; prev = r.plan;
    } catch (e) { err = e.message || 'Не удалось загрузить план'; }
    try {
      const raw = await loadReportData();
      // 12 полных месяцев до планируемого: факт по категориям, планы, доходы
      const months = Array.from({ length: 12 }, (_, i) => { const v = ym - 12 + i; return { ym: v, label: MON[v % 12], from: ymStart(v), to: ymEnd(v) }; });
      const first = raw.ops.reduce((m, o) => Math.min(m, ymOf(dayKey(o.date))), ym);
      const pe = pivot(raw, months, 'exp', 'cat'), pi = pivot(raw, months, 'inc', 'cat');
      const fact = new Map([...pe.rows, ...pi.rows].map((r) => [r.key, r.values]));
      const plans = new Map(); // ym → Map(cat → сумма)
      for (const b of raw.budgets) { const v = ymOf(b.month); if (!plans.has(v)) plans.set(v, new Map()); plans.get(v).set(b.category_id, Number(b.amount)); }
      const live = months.filter((m) => m.ym >= first).length || 1;
      const isExp = new Map(raw.cats.map((c) => [c.id, c.type === 'EXPENSE' && !c.is_debt]));
      hist = { months, fact, plans, live, first,
        inc: pi.totals, exp: pe.totals,
        planExp: months.map((m) => [...(plans.get(m.ym) ?? new Map())].reduce((s, [c, a]) => s + (isExp.get(c) ? a : 0), 0)) };
    } catch { hist = { none: true }; }
  });

  const num = (v) => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;
  const pl = (c) => num(txt[c.id]);
  const set = (c, v) => { txt[c.id] = v ? fmt(Math.round(v)) : ''; mode = ''; };
  const envOf = (id) => d?.envs.find((e) => e.id === id);
  const exp = $derived((d?.cats ?? []).filter((c) => !c.income));
  const inc = $derived((d?.cats ?? []).filter((c) => c.income));
  const mand = $derived(exp.filter((c) => c.mand)), opt = $derived(exp.filter((c) => !c.mand));
  const sum = (l) => l.reduce((s, c) => s + pl(c), 0);
  const ring = $derived(planRing(sum(inc), sum(mand), sum(opt)));

  // по категории: план и факт прошлого месяца, среднее за месяцы с данными, 6 последних месяцев
  const info = (c) => {
    if (!hist || hist.none) return null;
    const vals = hist.fact.get(c.id) ?? hist.months.map(() => 0);
    const live = vals.slice(12 - hist.live);
    return { pp: hist.plans.get(pv)?.get(c.id) ?? 0, pf: vals[11] ?? 0, avg: live.reduce((s, v) => s + v, 0) / live.length, six: vals.slice(6) };
  };
  const round50 = (v) => Math.round(v / 50) * 50;
  const FILLS = [['pp', `Как план ${GEN[pv % 12]}`], ['pf', `По факту ${GEN[pv % 12]}`], ['avg', 'По среднему за год']];
  function fillAll(k) {
    for (const c of d?.cats ?? []) { const i = info(c); if (i) txt[c.id] = i[k] ? fmt(k === 'avg' ? round50(i[k]) : Math.round(i[k])) : ''; }
    mode = k;
  }
  const spark = (six) => {
    const mx = Math.max(...six), mn = Math.min(...six), k = Math.max(1, mx - mn);
    return six.map((x, i) => `${(6 + i * 19.6).toFixed(1)},${(26 - ((x - mn) / k) * 20).toFixed(1)}`);
  };
  const hint = (c, i) => {
    const v = pl(c);
    if (!v) return ['нет плана', 'mu'];
    if (c.income || !i?.avg) return ['', 'mu'];
    const p = Math.round(((v - i.avg) / i.avg) * 100);
    return p < -15 ? [`ниже среднего на ${-p}%`, 'gd'] : p > 25 ? [`выше среднего на ${p}%`, 'mu'] : ['около среднего', 'mu'];
  };
  const tot = (l, k) => l.reduce((s, c) => s + (info(c)?.[k] ?? 0), 0);

  // график: 6 прошлых месяцев (доход, план и факт расходов) и новый план
  const bars = $derived.by(() => {
    if (!hist || hist.none) return [];
    const idx = [6, 7, 8, 9, 10, 11];
    const top = Math.max(1, ...idx.map((i) => Math.max(hist.inc[i], hist.exp[i], hist.planExp[i])), ring.inc, ring.exp) * 1.05;
    const l = idx.map((i, k) => ({ m: hist.months[i].label, inc: (hist.inc[i] / top) * 100, pl: (hist.planExp[i] / top) * 100, fa: (hist.exp[i] / top) * 100, over: hist.planExp[i] > 0 && hist.exp[i] > hist.planExp[i], dl: k * 60, nx: false }));
    l.push({ m: MON[ym % 12], inc: (ring.inc / top) * 100, pl: (ring.exp / top) * 100, fa: 0, over: false, dl: 400, nx: true });
    return l;
  });
  const avgExp = $derived(hist && !hist.none ? hist.exp.slice(12 - hist.live).reduce((s, v) => s + v, 0) / hist.live : 0);

  async function save() {
    busy = true; err = '';
    try {
      const vals = {}; for (const c of d.cats) vals[c.id] = pl(c);
      await savePlan(month, vals, ids, prev);
      closePlan();
    } catch (e) { err = e.message || 'Не удалось сохранить'; }
    busy = false;
  }
  const blur = (c) => { txt[c.id] = pl(c) ? fmt(pl(c)) : ''; };
</script>

<section class="dp">
  <div class="dh">
    <div class="t"><button class="bk" onclick={closePlan}><span class="ch">‹</span>Бюджет</button><h1>План на {FULL[ym % 12]} {Math.floor(ym / 12)}</h1><div class="sb">нажми на любую цифру — она встанет в план</div></div>
    <div class="fa"><span class="sb">Заполнить всё:</span>
    <div class="sg">{#each FILLS as [k, t] (k)}<button class:on={mode === k} disabled={!hist || hist.none} onclick={() => fillAll(k)}>{t}</button>{/each}</div></div>
    <button class="btn gold" disabled={busy || !d} onclick={save}>{busy ? 'Сохраняю…' : 'Сохранить план'}</button>
  </div>
  {#if err}<p class="er">{err}</p>{/if}

  <div class="dg">
    <div class="c5 rise"><PlanHead {ring} label={'План ' + GEN[ym % 12]} wide /></div>
    <div class="lux c7 rise ch">
      <div class="tt"><h2>Расходы по месяцам и новый план</h2>{#if avgExp}<span class="sb">в среднем {fmt(Math.round(avgExp))} ₴ в месяц</span>{/if}</div>
      {#if bars.length}
        <div class="bars">
          {#each bars as b (b.m + b.nx)}
            <div class="bm" class:nx={b.nx}><div class="cl"><i class="in" style:height="{b.inc}%" style:animation-delay="{b.dl}ms"></i><i class="pl" class:nx={b.nx} style:height="{b.pl}%" style:animation-delay="{b.dl}ms"></i><i class="fa" class:over={b.over} style:height="{b.fa}%" style:animation-delay="{b.dl}ms"></i></div><span>{b.m}</span></div>
          {/each}
        </div>
        <div class="lg"><span><i class="in"></i>Доход</span><span><i class="pl"></i>План расходов</span><span><i class="fa"></i>Факт расходов</span><span><i class="ov"></i>Факт выше плана</span><span class="nx">{MON[ym % 12]} — новый план</span></div>
      {:else}<p class="msg">{hist?.none ? 'История не загрузилась' : 'Считаю историю…'}</p>{/if}
    </div>
  </div>

  {#if d}
    <div class="lux tb">
      <div class="pt th"><span>Категория</span><span><i class="lg">План {GEN[pv % 12]}</i><i class="sh">План {MON[pv % 12].toLowerCase()}.</i></span><span><i class="lg">Факт {GEN[pv % 12]}</i><i class="sh">Факт {MON[pv % 12].toLowerCase()}.</i></span><span><i class="lg">Среднее в месяц</i><i class="sh">Среднее</i></span><span><i class="lg">6 месяцев</i><i class="sh">6 мес.</i></span><span><i class="lg">План {GEN[ym % 12]}</i><i class="sh">План {MON[ym % 12].toLowerCase()}.</i></span></div>
      {#each [['Доходы', inc], ['Обязательные', mand], ['Необязательные', opt]] as [h, l] (h)}
        {#if l.length}
          <div class="pt gh"><span>{h}</span><span>{hist && !hist.none ? fmt(tot(l, 'pp')) : ''}</span><span>{hist && !hist.none ? fmt(tot(l, 'pf')) : ''}</span><span>{hist && !hist.none ? fmt(Math.round(tot(l, 'avg'))) : ''}</span><span></span><span>{fmt(sum(l))} ₴</span></div>
          {#each l as c (c.id)}
            {@const i = info(c)}
            {@const e = envOf(c.env)}
            {@const h2 = hint(c, i)}
            <div class="pt rw">
              <div class="nm"><div class="ic"><Icon name={c.icon} size={16} /></div><div class="m"><b>{c.name}</b><small>{c.income ? 'доход' : e ? `✉ ${e.name} · в конверте ${fmt(e.balance)} ₴` : '₴ платится из Cash'}</small></div></div>
              {#if i}
                <span><button class="pk" title="Взять в план" onclick={() => set(c, i.pp)}>{fmt(i.pp)}</button></span>
                <span><button class="pk" title="Взять в план" onclick={() => set(c, i.pf)}>{fmt(Math.round(i.pf))}{#if !c.income && i.pp}<small class:neg={i.pf > i.pp} class:pos={i.pf <= i.pp}>{Math.round((i.pf / i.pp) * 100)}% плана</small>{/if}</button></span>
                <span><button class="pk" title="Взять в план" onclick={() => set(c, round50(i.avg))}>{fmt(Math.round(i.avg))}</button></span>
                {@const sp = spark(i.six)}
                <svg class="spk" viewBox="0 0 110 30" aria-hidden="true"><polyline points={sp.join(' ')} fill="none" stroke="#E8C277" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /><circle cx="104" cy={sp[5].split(',')[1]} r="2.6" fill="#F6E3A1" /></svg>
              {:else}<span class="mu">…</span><span class="mu">…</span><span class="mu">…</span><span></span>{/if}
              <span class="in"><input class="am" class:lo={h2[1] === 'gd'} inputmode="numeric" placeholder="0" bind:value={txt[c.id]} onfocus={(ev) => ev.currentTarget.select()} onblur={() => blur(c)} oninput={() => (mode = '')} aria-label="План {c.name}" /><small class={h2[1]}>{h2[0]}</small></span>
            </div>
          {/each}
        {/if}
      {/each}
    </div>
    <p class="sb nt">Накопления в конвертах в план не входят: остаток конверта виден под названием категории. Подсказка под полем сравнивает план со средним: золотая — план заметно ниже обычных трат.</p>
  {:else}<p class="msg">Загружаю категории…</p>{/if}
</section>

<style>
  .c5 { grid-column: span 5; } .c7 { grid-column: span 7; }
  .ch { display: flex; flex-direction: column; gap: 10px; }
  .bars { flex: 1; display: flex; align-items: flex-end; gap: 14px; min-height: 170px; padding-top: 6px; }
  .bm { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; min-width: 0; }
  .cl { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; gap: 4px; }
  .cl i { width: 30%; max-width: 16px; border-radius: 6px 6px 3px 3px; transform-origin: bottom; animation: grow .9s cubic-bezier(.2, .9, .3, 1) both; }
  .cl .in { background: rgba(126, 208, 138, .55); } .cl .pl { background: rgba(232, 194, 119, .35); } .cl .pl.nx { background: rgba(232, 194, 119, .18); box-shadow: inset 0 0 0 1.5px #F6E3A1; }
  .cl .fa { background: #E8C277; } .cl .fa.over { background: #FF8A7E; }
  .bm span { font-size: 12px; color: #9A917B; } .bm.nx span { color: #E8C277; font-weight: 600; }
  .lg { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12px; color: #cfc8b3; white-space: nowrap; }
  .lg i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 6px; }
  .lg .in { background: rgba(126, 208, 138, .55); } .lg .pl { background: rgba(232, 194, 119, .35); } .lg .fa { background: #E8C277; } .lg .ov { background: #FF8A7E; }
  .lg .nx { margin-left: auto; color: #E8C277; }
  @keyframes grow { from { transform: scaleY(0); } }
  .fa { display: flex; align-items: center; gap: 10px; }
  .th i { font-style: normal; } .th .sh { display: none; }
  .tb { padding: 6px 0 10px; }
  .pt { display: grid; grid-template-columns: minmax(0, 1.7fr) repeat(3, minmax(84px, .8fr)) 112px 140px; align-items: center; gap: 10px; padding: 0 18px; min-height: 54px; font-size: 14px; font-variant-numeric: tabular-nums; }
  .pt > * { min-width: 0; text-align: right; white-space: nowrap; }
  .pt > :first-child { text-align: left; }
  .th { min-height: 40px; font-size: 11.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #7D7560; }
  .th > * { overflow: hidden; text-overflow: ellipsis; }
  .rw { border-top: .5px solid rgba(255, 255, 255, .07); }
  .rw:hover { background: rgba(232, 194, 119, .04); }
  .gh { min-height: 44px; font-weight: 700; color: #E8C277; border-top: 1px solid rgba(232, 194, 119, .25); }
  .gh > :first-child { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; }
  .nm { display: flex; align-items: center; gap: 12px; }
  .m { min-width: 0; } .m b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  .m small { display: block; font-size: 12px; color: #9A917B; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; }
  .pk { height: 32px; padding: 0 9px; margin-right: -9px; border-radius: 9px; text-align: right; font-variant-numeric: tabular-nums; transition: box-shadow .15s, background .15s, color .15s; }
  .pk:hover { box-shadow: inset 0 0 0 1px rgba(232, 194, 119, .55); background: rgba(232, 194, 119, .06); color: #F6E3A1; }
  .pk small { display: block; font-size: 11px; margin-top: -2px; }
  .spk { width: 104px; height: 30px; margin-left: auto; display: block; }
  .in { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; padding: 6px 0; }
  .in .am { width: 130px; }
  .am.lo { box-shadow: 0 0 0 1.5px rgba(246, 201, 121, .6); }
  .in small { font-size: 11px; min-height: 13px; }
  .nt { margin: 0 6px; }
  @media (max-width: 1279px) {
    .c5, .c7 { grid-column: 1 / -1; }
    .pt { grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(74px, .8fr)) 90px 130px; gap: 8px; padding: 0 14px; font-size: 13px; }
    .spk { width: 84px; }
    .th .lg { display: none; } .th .sh { display: inline; }
    .in .am { width: 120px; }
  }
</style>
