<script>
  import { anGo } from '../lib/analytics.svelte.js';
  import { go } from '../lib/hotkeys.js';
  import { untrack } from 'svelte';
  import Screen from '../lib/Screen.svelte';
  import Skeleton from '../lib/Skeleton.svelte';
  import Icon from '../lib/Icon.svelte';
  import { bg, bd, co, openCats, openPlan, openDist, openCatOps } from '../lib/budget.svelte.js';
  import { peek } from '../lib/cache.svelte.js';
  import { loadBudgetMonth, monthKey } from '../lib/budget.js';
  import { fmt } from '../lib/format.js';
  import { view } from '../lib/desktop.svelte.js';
  import PlanPage from '../desk/PlanPage.svelte';
  import DistPage from '../desk/DistPage.svelte';
  import CatsPage from '../desk/CatsPage.svelte';

  const MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const now = new Date();
  const cur = now.getFullYear() * 12 + now.getMonth();
  let pick = $state(false), err = $state('');
  const ym = $derived(bg.ym);
  const month = $derived(monthKey(Math.floor(ym / 12), ym % 12));
  const d = $derived(bd[month]);
  const months = Array.from({ length: 8 }, (_, i) => cur - 5 + i);

  async function load(m = month) {
    try { bd[m] = await loadBudgetMonth(m); err = ''; } catch (e) { if (!bd[m]) err = e.message || 'Не удалось загрузить'; }
  }
  // грузим при открытии, смене месяца и когда обновились общие данные (новая операция, возврат в приложение).
  // untrack обязателен: load читает и перезаписывает bd — без него эффект запускал бы сам себя без остановки
  $effect(() => { peek('home'); const m = month; untrack(() => load(m)); });
  // после закрытия любого окна бюджета цифры на экране обновляются
  let was = false;
  $effect(() => { const open = bg.cats || bg.plan || bg.dist || !!co.cat; if (was && !open) load(); was = open; });

  // доля месяца, которая уже прошла
  const days = $derived(new Date(Math.floor(ym / 12), ym % 12 + 1, 0).getDate());
  const day = $derived(ym < cur ? days : ym > cur ? 0 : now.getDate());
  const T = $derived(day / days);
  // дни до конца месяца вместе с сегодняшним, как на Главной
  const left = $derived(ym < cur ? 0 : ym > cur ? days : days - day + 1);
  const pace = (c) => (c.mode === 'spread' ? c.plan * T : c.mode === 'chunks' ? c.plan / c.parts * Math.min(c.parts, Math.max(1, Math.ceil(T * c.parts - 1e-9))) : 0);

  function info(c) {
    const o = { cap: '', tone: '', ticks: [], w: c.plan > 0 ? Math.min(100, c.fact / c.plan * 100) : 0 };
    if (c.plan > 0 && c.fact > c.plan) { o.cap = `перерасход ${fmt(c.fact - c.plan)} ₴`; o.tone = 'o'; return o; }
    if (!c.plan) { o.cap = c.fact ? 'без плана' : ''; return o; }
    if (c.mode === 'lump') { if (c.fact >= c.plan) { o.cap = 'оплачено ✓'; o.tone = 'g'; } else o.cap = 'разово · ждёт оплаты'; return o; }
    const e = pace(c);
    if (c.mode === 'spread') {
      o.ticks = [{ at: T * 100 }];
      const dd = c.fact - e;
      if (c.fact > e * 1.2 && dd >= Math.max(100, c.plan * .03)) { o.cap = `впереди на ${fmt(dd)} ₴` + (left ? ` · по ${fmt((c.plan - c.fact) / left)} ₴/день` : ''); o.tone = 'w'; }
    } else {
      const due = Math.min(c.parts, Math.max(1, Math.ceil(T * c.parts - 1e-9)));
      for (let k = 1; k < c.parts; k++) o.ticks.push({ at: k / c.parts * 100, f: k !== due });
      const need = e - c.fact;
      o.cap = need > 0 ? `порция ${due} из ${c.parts} · ещё ${fmt(need)} ₴` : 'порция в графике';
    }
    return o;
  }
  const exp = $derived((d?.cats ?? []).filter((c) => !c.income && !c.debt && (c.plan > 0 || c.fact > 0)));
  const mand = $derived(exp.filter((c) => c.mand && c.plan > 0));
  const opt = $derived(exp.filter((c) => !c.mand && c.plan > 0));
  const out = $derived([...(d?.cats ?? []).filter((c) => !c.income && c.debt && c.fact > 0), ...exp.filter((c) => !c.plan && c.fact > 0)]);
  const inc = $derived((d?.cats ?? []).filter((c) => c.income));
  const sum = (l, k) => l.reduce((s, x) => s + x[k], 0);
  const planned = $derived(sum([...mand, ...opt], 'plan'));
  const spent = $derived(sum([...mand, ...opt], 'fact'));
  const perDay = $derived(left ? Math.max(0, planned - spent) / left : 0);
  const badge = $derived(ym === cur ? Math.round((d?.free ?? []).reduce((s, v) => s + v, 0)) : 0);
  // для компьютера: исполнение плана по группам и график «план и факт»
  const pctOf = (f, p) => (p > 0 ? Math.round((f / p) * 100) : 0);
  const worst = $derived([...mand, ...opt].filter((c) => c.fact > c.plan).sort((a, b) => (b.fact - b.plan) - (a.fact - a.plan))[0]);
  const pf = $derived.by(() => {
    const l = [...mand, ...opt].sort((a, b) => b.plan - a.plan).slice(0, 10);
    const top = Math.max(1, ...l.map((c) => Math.max(c.plan, c.fact)));
    return l.map((c) => ({ c, p: (c.plan / top) * 100, f: Math.max(1.5, (c.fact / top) * 100), over: c.fact > c.plan }));
  });
  const incGroups = $derived(['Аванс', 'Зарплата', 'Другое'].map((g, i) => { const l = inc.filter((c) => c.grp === g); return { g, l, plan: sum(l, 'plan'), got: sum(l, 'fact'), free: d?.free[i] ?? 0 }; }).filter((x) => x.l.length));
</script>

{#if view.desktop && bg.plan}<PlanPage />
{:else if view.desktop && bg.dist}<DistPage />
{:else if view.desktop && bg.cats}<CatsPage />
{:else}
<Screen title="Бюджет">
  <div class="hd">
    {#if view.desktop && d}
      <div class="dk">
        <button class="btn gold" onclick={openPlan}><Icon name="chart" size={16} />План</button>
        <button class="btn" onclick={openCats}><Icon name="tag" size={16} />Категории</button>
        <button class="btn" onclick={openDist}><Icon name="swap" size={16} />Разложить{#if badge > 0}<span class="bd2">{fmt(badge)}</span>{/if}</button>
      </div>
    {/if}
    <button class="mp" class:o={pick} onclick={() => (pick = !pick)}>{MON[ym % 12]} {Math.floor(ym / 12)}<Icon name="chevron" size={14} /></button>
    <div class="pop" class:o={pick}>{#each months as m (m)}<button class:on={m === ym} onclick={() => { bg.ym = m; pick = false; }}>{MON[m % 12]} {Math.floor(m / 12)}{#if m === cur}<small>сейчас</small>{/if}</button>{/each}<button class="own" onclick={() => { pick = false; anGo.plan = true; go('analytics'); }}>Свой период<small>в аналитике</small></button></div>
  </div>

  {#snippet group(h, l)}
    {#if l.length}
      <h2>{h}<span><b>{fmt(sum(l, 'fact'))}</b> из {fmt(sum(l, 'plan'))} ₴</span></h2>
      <div class="grp">{#each l as c (c.id)}{@const x = info(c)}
        <button class="r" onclick={() => openCatOps(c, ym)}>
          <div class="ic"><Icon name={c.icon} size={17} /></div>
          <div class="m"><b>{c.name}</b>{#if x.cap}<small class={x.tone}>{x.cap}</small>{/if}
            <div class="bar"><i class={x.tone === 'o' ? 'o' : x.tone === 'w' ? 'w' : ''} style:width="{x.w}%"></i>{#each x.ticks as t}<s class:f={t.f} style:left="{t.at}%"></s>{/each}</div></div>
          <div class="rt" class:o={x.tone === 'o'}>{x.tone === 'o' ? '−' + fmt(c.fact - c.plan) : fmt(Math.max(0, c.plan - c.fact))} ₴<small>из {fmt(c.plan)}</small></div>
        </button>{/each}</div>
    {/if}
  {/snippet}

  {#if !d}
    {#if err}<p class="er">{err}</p>{:else}<Skeleton count={10} />{/if}
  {:else if view.desktop}
    <!-- компьютер: сетка по утверждённому макету -->
    <div class="dg">
      <div class="cd c7 rise">
        <i class="au"></i>
        <div class="cap"><span class="dot"></span>Бюджет · потрачено</div>
        <div class="big"><div class="v">{fmt(spent)}<small>₴</small></div><div class="of">{#if spent > planned}<b>перерасход {fmt(spent - planned)} ₴</b>{/if}из {fmt(planned)} ₴</div></div>
        <div class="trk"><i class:ov={spent > planned} style:width="{planned ? Math.min(100, spent / planned * 100) : 0}%"></i><s style:left="{T * 100}%"></s></div>
        <div class="nt">Черта — сегодня: прошло {Math.round(T * 100)}% месяца, потрачено {pctOf(spent, planned)}% плана</div>
        <div class="kp"><span>Можно в день<b>{left && ym >= cur ? '≈ ' + fmt(perDay) + ' ₴' : '—'}</b></span><span>Осталось<b>{left} дн.</b></span><span>Вне плана<b class:neg={sum(out, 'fact') > 0}>{fmt(sum(out, 'fact'))} ₴</b></span></div>
      </div>
      <div class="lux c5 ex rise">
        <div class="lt"><h3>Исполнение плана</h3><b class="gt">{pctOf(spent, planned)}%</b></div>
        {#each [['Обязательные', mand, '#E8C277'], ['Необязательные', opt, '#F6C979']] as [n, l, col] (n)}
          {@const f = sum(l, 'fact')}{@const p = sum(l, 'plan')}
          <div class="eg">
            <div class="er2"><i style:background={col}></i><span class="en">{n}</span><span class="es">{fmt(f)} из {fmt(p)} ₴</span><b class:neg={f > p}>{pctOf(f, p)}%</b></div>
            <div class="eb"><i class:o={f > p} class:w={f <= p && pctOf(f, p) > 85} style:width="{p ? Math.min(100, f / p * 100) : 0}%"></i><s style:left="{T * 100}%"></s></div>
          </div>
        {/each}
        {#if worst}
          <button class="al" onclick={() => openCatOps(worst, ym)}><b class="neg">!</b><span>{worst.name}: перерасход</span><b class="neg">{fmt(worst.fact - worst.plan)} ₴</b></button>
        {:else}
          <div class="al ok"><b>✓</b><span>Перерасхода по категориям нет</span></div>
        {/if}
      </div>
      {#if pf.length}
        <div class="lux c12 rise">
          <div class="lt"><h3>План и факт по категориям</h3><span class="lg"><i class="pl"></i>план <i class="fa"></i>факт</span></div>
          <div class="pfc">
            {#each pf as x (x.c.id)}
              <button class="pb" onclick={() => openCatOps(x.c, ym)} title="{x.c.name}: {fmt(x.c.fact)} из {fmt(x.c.plan)} ₴">
                <div class="pbars"><i class="pl" style:height="{x.p}%"></i><i class="fa" class:o={x.over} style:height="{x.f}%"></i></div>
                <span>{x.c.name.length > 12 ? x.c.name.split(' ')[0] : x.c.name}</span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
      <div class="c6">{@render group('Обязательные', mand)}</div>
      <div class="c6">{@render group('Необязательные', opt)}</div>
      {#if out.length}
        <div class="c12">
          <h2>Вне плана<span><b>{fmt(sum(out, 'fact'))}</b> ₴</span></h2>
          <div class="grp" class:cols={out.length > 1}>{#each out as c (c.id)}<button class="r" onclick={() => openCatOps(c, ym)}><div class="ic re"><Icon name={c.icon} size={17} /></div><div class="m"><b>{c.name}</b><small>{c.debt ? 'погашение долга' : 'без плана'}</small></div><div class="rt o">−{fmt(c.fact)} ₴</div></button>{/each}</div>
        </div>
      {/if}
      <div class="c12">
        <h2>Доходы<span><b>{fmt(sum(inc, 'fact'))}</b> из {fmt(sum(inc, 'plan'))} ₴</span></h2>
        <div class="inc" style:grid-template-columns="repeat({incGroups.length || 1}, minmax(0, 1fr))">
          {#each incGroups as x (x.g)}
            <button class="lux ic2" class:hl={ym === cur && x.free > 0} onclick={openDist}>
              <span class="il">{x.g}</span>
              {#if x.got > 0 && x.got >= x.plan}<b class="iv pos">✓ {fmt(x.got)} ₴</b>{:else if x.got > 0}<b class="iv">{fmt(x.got)} ₴ <small>из {fmt(x.plan)}</small></b>{:else}<b class="iv mu">{fmt(x.plan)} ₴ <small>ожидается</small></b>{/if}
              <span class="is" class:gd={ym === cur && x.free > 0}>{ym === cur && x.free > 0 ? 'не распределено ' + fmt(x.free) + ' ₴ →' : x.l.map((c) => c.name).slice(0, 3).join(', ')}</span>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <div class="cd">
      <i class="au"></i>
      <div class="cap"><span class="dot"></span>Бюджет · потрачено</div>
      <div class="big"><div class="v">{fmt(spent)}<small>₴</small></div><div class="of">{#if spent > planned}<b>перерасход {fmt(spent - planned)} ₴</b>{/if}из {fmt(planned)} ₴</div></div>
      <div class="trk"><i class:ov={spent > planned} style:width="{planned ? Math.min(100, spent / planned * 100) : 0}%"></i><s style:left="{T * 100}%"></s></div>
      <div class="kp"><span>Можно в день<b>{left && ym >= cur ? '≈ ' + fmt(perDay) + ' ₴' : '—'}</b></span><span>Осталось<b>{left} дн.</b></span><span>Вне плана<b>{fmt(sum(out, 'fact'))} ₴</b></span></div>
    </div>

    <div class="acts">
      <button class="ab p" onclick={openPlan}><Icon name="chart" size={17} />План</button>
      <button class="ab" onclick={openCats}><Icon name="tag" size={17} />Категории</button>
      <button class="ab" onclick={openDist}><Icon name="swap" size={17} />Разложить{#if badge > 0}<span class="bd">{fmt(badge)}</span>{/if}</button>
    </div>

    {@render group('Обязательные', mand)}
    {@render group('Необязательные', opt)}

    {#if out.length}
      <h2>Вне плана<span><b>{fmt(sum(out, 'fact'))}</b> ₴</span></h2>
      <div class="grp">{#each out as c (c.id)}<button class="r" onclick={() => openCatOps(c, ym)}><div class="ic re"><Icon name={c.icon} size={17} /></div><div class="m"><b>{c.name}</b><small>{c.debt ? 'погашение долга' : 'без плана'}</small></div><div class="rt o">−{fmt(c.fact)} ₴</div></button>{/each}</div>
    {/if}

    <h2>Доходы<span><b>{fmt(sum(inc, 'fact'))}</b> из {fmt(sum(inc, 'plan'))} ₴</span></h2>
    <div class="grp">{#each incGroups as x (x.g)}
      <button class="r" onclick={openDist}>
        <div class="ic"><Icon name={x.g === 'Аванс' ? 'card' : x.g === 'Зарплата' ? 'wallet' : 'swap'} size={17} /></div>
        <div class="m"><b>{x.g}</b><small>{ym === cur && x.free > 0 ? 'не распределено ' + fmt(x.free) + ' ₴' : x.l.map((c) => c.name).slice(0, 3).join(', ')}</small></div>
        <div class="rt">{#if x.got > 0 && x.got >= x.plan}<span class="ok">✓ {fmt(x.got)} ₴</span>{:else if x.got > 0}{fmt(x.got)} ₴<small>из {fmt(x.plan)}</small>{:else}<span class="mu">{fmt(x.plan)} ₴</span><small>ожидается</small>{/if}</div>
      </button>{/each}</div>
  {/if}
</Screen>
{/if}

<style>
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .hd { position: relative; display: flex; justify-content: flex-end; margin: -46px 0 12px; height: 34px; }
  .mp { display: flex; align-items: center; gap: 5px; height: 34px; padding: 0 13px; border-radius: 99px; background: var(--card); box-shadow: var(--shadow), inset 0 0 0 .5px var(--line); font-size: 14px; font-weight: 600; color: var(--gold); }
  .mp :global(svg) { transition: transform .25s; } .mp.o :global(svg) { transform: rotate(180deg); }
  .pop { position: absolute; right: 0; top: 42px; z-index: 20; min-width: 190px; border-radius: 16px; background: var(--glass); backdrop-filter: blur(24px) saturate(1.6); -webkit-backdrop-filter: blur(24px) saturate(1.6); box-shadow: 0 12px 36px rgba(0, 0, 0, .28), inset 0 0 0 .5px var(--rim); padding: 6px; opacity: 0; transform: scale(.9) translateY(-6px); transform-origin: top right; pointer-events: none; transition: .22s cubic-bezier(.2, .9, .3, 1.2); }
  .pop .own { gap: 14px; align-items: baseline; white-space: nowrap; margin-top: 4px; border-top: .5px solid var(--sep, rgba(128,128,128,.25)); border-radius: 0 0 11px 11px; color: var(--gold); }
  .pop.o { opacity: 1; transform: none; pointer-events: auto; }
  .pop button { display: flex; justify-content: space-between; width: 100%; padding: 11px 12px; border-radius: 11px; font-size: 15px; } .pop button.on { background: var(--gold-soft); color: var(--gold); font-weight: 600; } .pop small { color: var(--muted); font-size: 12px; }
  .cd { position: relative; border-radius: 26px; overflow: hidden; color: #F4EEDD; padding: 16px 18px; background: radial-gradient(120% 140% at 85% 0%, #2b2310, #101010 62%); box-shadow: 0 0 0 .5px rgba(232, 194, 119, .45), 0 14px 30px -16px rgba(232, 194, 119, .35), inset 0 1px 0 rgba(255, 232, 160, .35); }
  .au { position: absolute; right: -40px; top: -50px; width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .28), rgba(244, 190, 90, 0) 66%); animation: br 6s ease-in-out infinite; pointer-events: none; }
  @keyframes br { 50% { transform: scale(1.2); opacity: .6; } }
  .cap { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #a99366; }
  .dot { position: relative; width: 6px; height: 6px; border-radius: 50%; background: #E8C277; } .dot::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: #E8C277; animation: pl 2.2s ease-out infinite; }
  @keyframes pl { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(3.4); opacity: 0; } }
  .big { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; margin: 8px 0 12px; }
  .v { font-size: 40px; font-weight: 700; letter-spacing: -.03em; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; } .v small { font-size: .45em; color: #E8C277; margin-left: 3px; }
  .of { font-size: 12.5px; color: #a99366; text-align: right; line-height: 1.35; } .of b { color: #FF8A7E; font-weight: 600; display: block; font-size: 14px; }
  .trk { position: relative; height: 8px; border-radius: 99px; background: rgba(232, 194, 119, .16); }
  .trk i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg, #9C7420, #F6E3A1); transition: width 1s cubic-bezier(.2, .8, .2, 1); } .trk i.ov { background: linear-gradient(90deg, #C2352B, #FF8A7E); }
  .trk s { position: absolute; top: -4px; bottom: -4px; width: 2px; border-radius: 1px; background: #fff; opacity: .85; }
  .kp { display: grid; grid-template-columns: repeat(3, 1fr); margin-top: 20px; border-top: .5px solid rgba(232, 194, 119, .18); padding-top: 11px; font-size: 12px; color: #a99366; }
  .kp span { display: flex; flex-direction: column; gap: 2px; } .kp span + span { padding-left: 14px; border-left: .5px solid rgba(232, 194, 119, .18); } .kp b { color: #F4EEDD; font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .acts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 12px 0 20px; }
  .ab { position: relative; height: 44px; border-radius: 14px; background: var(--card); box-shadow: var(--shadow); display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--gold); transition: transform .15s; } .ab:active { transform: scale(.95); }
  .ab.p { background: linear-gradient(160deg, #EBC77A, #B8862C); color: #fff; }
  .bd { position: absolute; top: -6px; right: 4px; background: var(--neg); color: #fff; font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 99px; }
  h2 { display: flex; justify-content: space-between; margin: 0 16px 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .4px; color: var(--muted); font-weight: 600; }
  h2 span { text-transform: none; letter-spacing: 0; font-weight: 400; } h2 span b { color: var(--text); font-weight: 600; }
  .grp { background: var(--card); border-radius: 16px; margin-bottom: 22px; overflow: hidden; box-shadow: var(--shadow); }
  .r { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 14px; text-align: left; position: relative; min-height: 56px; transition: background .15s; } .r:active { background: var(--fill); }
  .r + .r::before { content: ""; position: absolute; left: 58px; right: 0; top: 0; border-top: .5px solid var(--line); }
  .ic { width: 34px; height: 34px; border-radius: 50%; background: var(--gold-soft); color: var(--gold); display: grid; place-items: center; flex: none; } .ic.re { background: rgba(215, 0, 21, .1); color: var(--neg); }
  .m { flex: 1; min-width: 0; } .m b { display: block; font-weight: 500; } .m small { display: block; font-size: 11.5px; color: var(--muted); margin-top: 1px; }
  .m small.w { color: #B07416; } .m small.o { color: var(--neg); } .m small.g { color: var(--pos); }
  .bar { position: relative; height: 4px; border-radius: 2px; background: rgba(118, 118, 128, .2); margin-top: 6px; }
  .bar i { display: block; height: 100%; border-radius: 2px; background: var(--gold); transition: width .8s cubic-bezier(.2, .8, .2, 1); } .bar i.w { background: #E8A33A; } .bar i.o { background: var(--neg); }
  .bar s { position: absolute; top: -3px; bottom: -3px; width: 2px; border-radius: 1px; background: var(--text); opacity: .65; } .bar s.f { opacity: .2; }
  .rt { text-align: right; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; } .rt small { display: block; font-weight: 400; font-size: 11.5px; color: var(--muted); }
  .rt.o { color: var(--neg); } .ok { color: var(--pos); } .mu { color: var(--muted); font-weight: 400; }
  .er { text-align: center; color: var(--neg); }
  /* компьютер */
  .dk { display: flex; gap: 10px; margin-right: 10px; }
  .btn { position: relative; display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 15px; border-radius: 17px; font-size: 14px; font-weight: 500;
    background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); color: #F4EEDD; white-space: nowrap; }
  .btn :global(svg) { color: #E8C277; }
  .btn.gold { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; font-weight: 700; box-shadow: 0 6px 20px -6px rgba(232,194,119,.6), inset 0 1px 0 rgba(255,255,255,.6); }
  .btn.gold :global(svg) { color: #1a150d; }
  .bd2 { padding: 1px 8px; border-radius: 10px; background: #FF8A7E; color: #1a0d0b; font-size: 12px; font-weight: 700; }
  .dg { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px; align-items: stretch; }
  .c5 { grid-column: span 5; } .c6 { grid-column: span 6; min-width: 0; } .c7 { grid-column: span 7; } .c12 { grid-column: 1 / -1; min-width: 0; }
  .dg .cd { padding: 18px 20px; display: flex; flex-direction: column; }
  .dg .v { font-size: 42px; }
  .dg .trk { height: 12px; margin-top: 6px; } .dg .trk s { top: -5px; bottom: -5px; }
  .nt { position: relative; margin-top: 10px; font-size: 12.5px; color: #a99366; }
  .dg .kp { margin-top: auto; padding-top: 12px; } .dg .cd .kp { margin-top: 18px; }
  .neg { color: #FF8A7E !important; } .pos { color: #7ED08A; } .gd { color: #E8C277 !important; }
  .lux { position: relative; border-radius: 26px; padding: 18px 20px; color: #F4EEDD; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); }
  .lt { display: flex; align-items: baseline; gap: 10px; margin-bottom: 14px; }
  .lt h3 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; }
  .gt { font-size: 28px; font-weight: 700; background: linear-gradient(100deg, #B8892B 0%, #F6E3A1 45%, #FFF6D6 60%, #E8C277 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .ex { display: flex; flex-direction: column; gap: 16px; } .ex .lt { margin: 0; }
  .er2 { display: flex; align-items: baseline; gap: 8px; font-size: 14px; white-space: nowrap; }
  .er2 i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .en { flex: 1; color: #cfc8b3; } .es { font-size: 12.5px; color: #9A917B; } .er2 b { width: 44px; text-align: right; }
  .eb { position: relative; height: 10px; margin-top: 8px; border-radius: 99px; background: rgba(232,194,119,.14); }
  .eb i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #F4DDA6, #D9A93F); transition: width .8s; }
  .eb i.w { background: linear-gradient(90deg, #F6C979, #E0913A); } .eb i.o { background: linear-gradient(90deg, #E27D6E, #B4574A); }
  .eb s { position: absolute; top: -4px; bottom: -4px; width: 2px; border-radius: 2px; background: rgba(244,238,221,.7); }
  .al { margin-top: auto; display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border-radius: 14px; background: rgba(255,138,126,.1); box-shadow: inset 0 0 0 .5px rgba(255,138,126,.35); font-size: 13px; white-space: nowrap; text-align: left; }
  .al span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: #F4EEDD; }
  .al.ok { background: rgba(126,208,138,.1); box-shadow: inset 0 0 0 .5px rgba(126,208,138,.35); } .al.ok b { color: #7ED08A; }
  .lg { font-size: 12.5px; color: #9A917B; display: flex; align-items: center; gap: 6px; }
  .lg i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; } .lg i + i, .lg i.fa { margin-left: 8px; }
  i.pl { background: rgba(232,194,119,.25); } i.fa { background: linear-gradient(180deg, #F6E3A1, #B8892B); } i.fa.o { background: linear-gradient(180deg, #FF8A7E, #B4574A); }
  .pfc { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 16px; height: 190px; }
  .pb { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .pbars { flex: 1; width: 100%; display: flex; gap: 4px; align-items: flex-end; justify-content: center; }
  .pbars i { width: 40%; max-width: 34px; border-radius: 6px 6px 3px 3px; }
  .pb span { max-width: 100%; font-size: 12.5px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pb:hover span { color: #F4EEDD; }
  .dg h2 { margin: 4px 6px 8px; }
  .dg .grp { margin-bottom: 0; }
  .grp.cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grp.cols .r:nth-child(2)::before { display: none; }
  .inc { display: grid; gap: 14px; }
  .ic2 { display: flex; flex-direction: column; gap: 6px; text-align: left; }
  .ic2.hl { box-shadow: inset 0 0 0 1px rgba(232,194,119,.55), 0 18px 40px rgba(184,134,44,.07); }
  .il { font-size: 13px; color: #9A917B; } .iv { font-size: 20px; font-weight: 700; } .iv small { font-size: 13px; font-weight: 400; color: #9A917B; } .is { font-size: 12.5px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 1279px) {
    .c5, .c7, .c6 { grid-column: 1 / -1; }
    .dk { gap: 8px; } .dk .btn { padding: 0 13px; } .dk .btn :global(svg) { display: none; }
    .pb:nth-child(n + 7) { display: none; }
  }
</style>
