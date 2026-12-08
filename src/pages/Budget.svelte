<script>
  import { _t, MONTHS_CAP } from '../lib/i18n.js';
  import { anGo } from '../lib/analytics.svelte.js';
  import { go } from '../lib/hotkeys.js';
  import { untrack } from 'svelte';
  import Screen from '../lib/Screen.svelte';
  import Skeleton from '../lib/Skeleton.svelte';
  import Icon from '../lib/Icon.svelte';
  import { bg, bd, co, openCats, openPlan, openDist, openCatOps } from '../lib/budget.svelte.js';
  import { peek } from '../lib/cache.svelte.js';
  import { loadBudgetMonth, monthKey } from '../lib/budget.js';
  import { fmt, plural } from '../lib/format.js';
  import { view } from '../lib/desktop.svelte.js';
  import PlanPage from '../desk/PlanPage.svelte';
  import DistPage from '../desk/DistPage.svelte';
  import CatsPage from '../desk/CatsPage.svelte';
  import { envGroups } from '../lib/pockets.js';

  const MON = MONTHS_CAP;
  const now = new Date();
  const cur = now.getFullYear() * 12 + now.getMonth();
  let pick = $state(false), err = $state('');
  const ym = $derived(bg.ym);
  const month = $derived(monthKey(Math.floor(ym / 12), ym % 12));
  const d = $derived(bd[month]);
  const months = Array.from({ length: 8 }, (_, i) => cur - 5 + i);

  async function load(m = month) {
    try { bd[m] = await loadBudgetMonth(m); err = ''; } catch (e) { if (!bd[m]) err = e.message || _t('Не удалось загрузить'); }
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
    if (c.plan > 0 && c.fact > c.plan) { o.cap = _t('перерасход {a} ₴', { a: fmt(c.fact - c.plan) }); o.tone = 'o'; return o; }
    if (!c.plan) { o.cap = c.fact ? _t('без плана') : ''; return o; }
    if (c.mode === 'lump') { if (c.fact >= c.plan) { o.cap = _t('оплачено ✓'); o.tone = 'g'; } else o.cap = _t('разово · ждёт оплаты'); return o; }
    const e = pace(c);
    if (c.mode === 'spread') {
      o.ticks = [{ at: T * 100 }];
      const dd = c.fact - e;
      if (c.fact > e * 1.2 && dd >= Math.max(100, c.plan * .03)) { o.cap = _t('впереди на {a} ₴', { a: fmt(dd) }) + (left ? _t(' · по {a} ₴/день', { a: fmt((c.plan - c.fact) / left) }) : ''); o.tone = 'w'; }
    } else {
      const due = Math.min(c.parts, Math.max(1, Math.ceil(T * c.parts - 1e-9)));
      for (let k = 1; k < c.parts; k++) o.ticks.push({ at: k / c.parts * 100, f: k !== due });
      const need = e - c.fact;
      o.cap = need > 0 ? _t('порция {a} из {b} · ещё {c} ₴', { a: due, b: c.parts, c: fmt(need) }) : _t('порция в графике');
    }
    return o;
  }
  const exp = $derived((d?.cats ?? []).filter((c) => !c.income && !c.debt && (c.plan > 0 || c.fact > 0)));
  // как группировать категории: обязательные/необязательные или по конвертам (как лежат деньги в папке)
  let by = $state(localStorage.getItem('aurum.budgetBy') === 'env' ? 'env' : 'mand');
  const setBy = (v) => { by = v; localStorage.setItem('aurum.budgetBy', v); };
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
  // компьютер: исполнение плана (процент, прошедшая доля месяца) и две группы для двойного кольца
  const P = $derived(pctOf(spent, planned));
  const TP = $derived(Math.round(T * 100));
  const gs = $derived([[_t('Обязательные'), mand, '#F6E3A1', 50], [_t('Необязательные'), opt, '#D9A542', 36]].map(([n, l, col, r]) => { const f = sum(l, 'fact'), p = sum(l, 'plan'), q = pctOf(f, p); return { n, col, r, f, p, q, over: f > p, fast: f <= p && ym === cur && q > TP + 10 }; }));
  const glist = $derived.by(() => {
    if (by !== 'env' || !d?.envs) return [[_t('Обязательные'), mand], [_t('Необязательные'), opt]];
    const { groups, none } = envGroups([...mand, ...opt].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), d.envs);
    return [...groups.filter((g) => g.cats.length).map((g) => ['✉ ' + g.env.name, g.cats]), [_t('₴ Без конверта'), none]];
  });
  const incGroups = $derived(['Аванс', 'Зарплата', 'Другое'].map((g, i) => { const l = inc.filter((c) => c.grp === g); return { g, l, plan: sum(l, 'plan'), got: sum(l, 'fact'), free: d?.free[i] ?? 0 }; }).filter((x) => x.l.length));
</script>

{#snippet bysw()}
  <span class="bys" role="group" aria-label={_t('Группировать')}><button class:on={by === 'mand'} onclick={(e) => { e.stopPropagation(); setBy('mand'); }}>{_t('Обязательные')}</button><button class:on={by === 'env'} onclick={(e) => { e.stopPropagation(); setBy('env'); }}>{_t('По конвертам')}</button></span>
{/snippet}

{#if view.desktop && bg.plan}<PlanPage />
{:else if view.desktop && bg.dist}<DistPage />
{:else if view.desktop && bg.cats}<CatsPage />
{:else if view.desktop}
<!-- компьютер: по утверждённому макету «Бюджет v2» — одна таблица вместо двух списков и графика -->
<section>
  <div class="head rise">
    <div class="ht"><div class="eb">{MON[ym % 12]} {Math.floor(ym / 12)}{#if ym === cur}{` · ${left === 1 ? _t('остался') : _t('осталось')} ${left} ${plural(left, _t('день'), _t('дня'), _t('дней'))}`}{/if}</div><h1 class="large-title">{_t('Бюджет')}</h1></div>
    <div class="dk">
      <button class="btn gold" onclick={openPlan}><Icon name="chart" size={16} />{_t('План')}</button>
      <button class="btn" onclick={openCats}><Icon name="tag" size={16} />{_t('Категории')}</button>
      <button class="btn" onclick={openDist}><Icon name="swap" size={16} />{_t('Разложить')}{#if badge > 0}<span class="bd2">{fmt(badge)}</span>{/if}</button>
      <div class="pk">
        <button class="mp" class:o={pick} onclick={() => (pick = !pick)}>{MON[ym % 12]} {Math.floor(ym / 12)}<Icon name="chevron" size={14} /></button>
        <div class="pop" class:o={pick}>{#each months as m (m)}<button class:on={m === ym} onclick={() => { bg.ym = m; pick = false; }}>{MON[m % 12]} {Math.floor(m / 12)}{#if m === cur}<small>{_t('сейчас')}</small>{/if}</button>{/each}<button class="own" onclick={() => { pick = false; anGo.plan = true; go('analytics'); }}>{_t('Свой период')}<small>{_t('в аналитике')}</small></button></div>
      </div>
    </div>
  </div>

  {#if !d}
    {#if err}<p class="er">{err}</p>{:else}<Skeleton count={10} />{/if}
  {:else}
        <div class="dg">
      <div class="cd c7 hero rise">
        <i class="au"></i>
        <div class="cap"><span class="dot"></span>{_t('Бюджет · потрачено')}</div>
        <div class="bvl"><div class="v">{fmt(spent)}<small>₴</small></div><span class="mu">{_t('из')} {fmt(planned)} ₴ · {P}%</span></div>
        <div class="bar0"><i class:ov={spent > planned} style:width="{planned ? Math.min(100, spent / planned * 100) : 0}%"></i>{#if ym === cur}<em style:left="{T * 100}%"></em><span class:rt={T > .8} class:lf={T < .12} style:left="{T * 100}%">{_t('сегодня')} · {TP}% {_t('месяца')}</span>{/if}</div>
        {#if spent > planned}<div class="pn neg">{_t('Перерасход')} {fmt(spent - planned)} ₴: {_t('потрачено больше, чем запланировано на месяц')}</div>
        {:else if ym === cur && P > TP + 3}<div class="pn warn">{_t('Чуть быстрее плана: потрачено')} {P}% {_t('бюджета, а прошло')} {TP}% {_t('месяца')}</div>
        {:else if ym === cur}<div class="pn pos">{_t('В графике: потрачено')} {P}% {_t('бюджета, прошло')} {TP}% {_t('месяца')}</div>
        {:else}<div class="pn mu">{_t('Исполнено')} {P}% {_t('плана')}</div>{/if}
        <div class="st3"><div><span>{_t('Можно в день')}</span><b>{left && ym >= cur ? '≈ ' + fmt(perDay) + ' ₴' : '—'}</b></div><div><span>{_t('Осталось по плану')}</span><b>{fmt(Math.max(0, planned - spent))} ₴</b></div><div><span>{_t('Вне плана')}</span><b class:neg={sum(out, 'fact') > 0}>{fmt(sum(out, 'fact'))} ₴</b></div></div>
      </div>
      <div class="lux c5 ex rise" style="--i:1">
        <div class="lt"><h3>{_t('Исполнение плана')}</h3><b class="gt">{P}%</b></div>
        <div class="dn">
          <svg width="132" height="132" viewBox="0 0 120 120" aria-hidden="true">
            {#each gs as g (g.n)}
              <circle cx="60" cy="60" r={g.r} fill="none" stroke={g.col} stroke-opacity=".14" stroke-width="10" />
              <circle class="arc" cx="60" cy="60" r={g.r} fill="none" stroke={g.over ? '#FF8A7E' : g.col} stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="{Math.min(100, g.q)} 100" transform="rotate(-90 60 60)" />
            {/each}
            {#if ym === cur}<line x1="60" y1="4" x2="60" y2="18" stroke="#F4EEDD" stroke-width="2" stroke-linecap="round" transform="rotate({T * 360} 60 60)" />{/if}
          </svg>
          <div class="lgd">
            {#each gs as g (g.n)}
              <div class="lr"><i style:background={g.col}></i><span>{g.n}</span><b class:neg={g.over} class:warn={g.fast}>{g.q}%</b><small>{fmt(g.f)} {_t('из')} {fmt(g.p)} ₴{g.over ? _t(' · перерасход') : g.fast ? _t(' · быстрее плана') : ''}</small></div>
            {/each}
          </div>
        </div>
        {#if worst}
          <button class="al" onclick={() => openCatOps(worst, ym)}><b class="neg">!</b><span>{worst.name}: {_t('перерасход')}</span><b class="neg">{fmt(worst.fact - worst.plan)} ₴</b></button>
        {:else}
          <div class="al ok"><b>✓</b><span>{_t('Перерасхода по категориям нет')}</span></div>
        {/if}
      </div>

      {#snippet trow(c)}{@const x = info(c)}
        <button class="tr rw" onclick={() => openCatOps(c, ym)}>
          <span class="nm"><span class="ci"><Icon name={c.icon} size={16} /></span><span class="nt2"><b>{c.name}</b>{#if x.cap}{@const k = x.cap.indexOf(_t(' · по '))}<small class={x.tone}>{k > 0 ? x.cap.slice(0, k) : x.cap}{#if k > 0}<span class="wd">{x.cap.slice(k)}</span>{/if}</small>{/if}</span></span>
          <span class="bl"><i class={x.tone === 'o' ? 'o' : x.tone === 'w' ? 'f' : ''} style:width="{x.w}%"></i>{#each x.ticks.filter((t) => t.f !== undefined) as t}<u style:left="{t.at}%"></u>{/each}{#if ym === cur}<em style:left="{T * 100}%"></em>{/if}</span>
          <span>{fmt(c.fact)} ₴</span><span class="mu">{fmt(c.plan)} ₴</span>
          <span class:neg={c.fact > c.plan} class:pos={c.fact === 0}>{c.fact > c.plan ? '−' + fmt(c.fact - c.plan) : fmt(c.plan - c.fact)} ₴</span>
        </button>
      {/snippet}
      {#snippet tgrp(h, l)}
        {#if l.length}
          <div class="tr gp"><span>{h}</span><span></span><span>{fmt(sum(l, 'fact'))} ₴</span><span>{fmt(sum(l, 'plan'))} ₴</span><span class:neg={sum(l, 'fact') > sum(l, 'plan')}>{fmt(Math.abs(sum(l, 'plan') - sum(l, 'fact')))} ₴</span></div>
          {#each l as c (c.id)}{@render trow(c)}{/each}
        {/if}
      {/snippet}
      <div class="lux c12 ct rise" style="--i:2">
        <div class="tr th"><span class="byw">{@render bysw()}</span><span>{_t('План и факт')}{#if ym === cur}<span class="wd">{_t(' · черта — сегодня')}</span>{/if}</span><span>{_t('Потрачено')}</span><span>{_t('План')}</span><span>{_t('Осталось')}</span></div>
        {#each glist as [h, l] (h)}{@render tgrp(h, l)}{/each}
        {#if out.length}
          <div class="tr gp ob"><span>{_t('Вне плана')}</span><span></span><span>{fmt(sum(out, 'fact'))} ₴</span><span>—</span><span></span></div>
          {#each out as c (c.id)}
            <button class="tr rw" onclick={() => openCatOps(c, ym)}>
              <span class="nm"><span class="ci re"><Icon name={c.icon} size={16} /></span><span class="nt2"><b>{c.name}</b><small>{c.debt ? _t('погашение долга') : _t('без плана')}</small></span></span>
              <span></span><span class="neg">{fmt(c.fact)} ₴</span><span class="mu">—</span><span></span>
            </button>
          {/each}
        {/if}
      </div>

      <div class="ih c12"><h3>{_t('Доходы')}</h3><span class="mu">{_t('получено')} {fmt(sum(inc, 'fact'))} {_t('из')} {fmt(sum(inc, 'plan'))} ₴</span></div>
      {#each incGroups as x, i (x.g)}
        {@const q = x.plan > 0 ? Math.min(100, x.got / x.plan * 100) : x.got > 0 ? 100 : 0}
        <button class="lux inc rise" class:hl={ym === cur && x.free > 0} style:grid-column="span {12 / incGroups.length}" style="--i:{3 + i}" onclick={openDist}>
          <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="rgba(126,208,138,.18)" stroke-width="5" /><circle class="arc" cx="22" cy="22" r="18" fill="none" stroke="#7ED08A" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="{q} 100" transform="rotate(-90 22 22)" /></svg>
          <span class="iw">
            <span class="il">{_t(x.g)}</span>
            {#if x.got > 0 && x.got >= x.plan}<span class="iv"><b class="pos">✓ {fmt(x.got)} ₴</b> <span class="mu wd">{_t('получено')}</span></span>
            {:else if x.got > 0}<span class="iv"><b>{fmt(x.got)} ₴</b> <span class="mu">{_t('из')} {fmt(x.plan)}</span></span>
            {:else}<span class="iv"><b>{fmt(x.plan)} ₴</b> <span class="mu">{_t('ожидается')}</span></span>{/if}
            <small class:gd={ym === cur && x.free > 0}>{ym === cur && x.free > 0 ? _t('свободно ') + fmt(x.free) + ' ₴ →' : x.l.map((c) => c.name).slice(0, 3).join(', ')}</small>
          </span>
        </button>
      {/each}
    </div>
  {/if}
</section>
{:else}
<Screen title={_t('Бюджет')}>
  <div class="hd">
    <button class="mp" class:o={pick} onclick={() => (pick = !pick)}>{MON[ym % 12]} {Math.floor(ym / 12)}<Icon name="chevron" size={14} /></button>
    <div class="pop" class:o={pick}>{#each months as m (m)}<button class:on={m === ym} onclick={() => { bg.ym = m; pick = false; }}>{MON[m % 12]} {Math.floor(m / 12)}{#if m === cur}<small>{_t('сейчас')}</small>{/if}</button>{/each}<button class="own" onclick={() => { pick = false; anGo.plan = true; go('analytics'); }}>{_t('Свой период')}<small>{_t('в аналитике')}</small></button></div>
  </div>

  {#snippet group(h, l)}
    {#if l.length}
      <h2>{h}<span><b>{fmt(sum(l, 'fact'))}</b> {_t('из')} {fmt(sum(l, 'plan'))} ₴</span></h2>
      <div class="grp">{#each l as c (c.id)}{@const x = info(c)}
        <button class="r" onclick={() => openCatOps(c, ym)}>
          <div class="ic"><Icon name={c.icon} size={17} /></div>
          <div class="m"><b>{c.name}</b>{#if x.cap}<small class={x.tone}>{x.cap}</small>{/if}
            <div class="bar"><i class={x.tone === 'o' ? 'o' : x.tone === 'w' ? 'w' : ''} style:width="{x.w}%"></i>{#each x.ticks as t}<s class:f={t.f} style:left="{t.at}%"></s>{/each}</div></div>
          <div class="rt" class:o={x.tone === 'o'}>{x.tone === 'o' ? '−' + fmt(c.fact - c.plan) : fmt(Math.max(0, c.plan - c.fact))} ₴<small>{_t('из')} {fmt(c.plan)}</small></div>
        </button>{/each}</div>
    {/if}
  {/snippet}

  {#if !d}
    {#if err}<p class="er">{err}</p>{:else}<Skeleton count={10} />{/if}
  {:else}
    <div class="cd">
      <i class="au"></i>
      <div class="cap"><span class="dot"></span>{_t('Бюджет · потрачено')}</div>
      <div class="big"><div class="v">{fmt(spent)}<small>₴</small></div><div class="of">{#if spent > planned}<b>{_t('перерасход')} {fmt(spent - planned)} ₴</b>{/if}{_t('из')} {fmt(planned)} ₴</div></div>
      <div class="trk"><i class:ov={spent > planned} style:width="{planned ? Math.min(100, spent / planned * 100) : 0}%"></i><s style:left="{T * 100}%"></s></div>
      <div class="kp"><span>{_t('Можно в день')}<b>{left && ym >= cur ? '≈ ' + fmt(perDay) + ' ₴' : '—'}</b></span><span>{_t('Осталось')}<b>{left} {_t('дн.')}</b></span><span>{_t('Вне плана')}<b>{fmt(sum(out, 'fact'))} ₴</b></span></div>
    </div>

    <div class="acts">
      <button class="ab p" onclick={openPlan}><Icon name="chart" size={17} />{_t('План')}</button>
      <button class="ab" onclick={openCats}><Icon name="tag" size={17} />{_t('Категории')}</button>
      <button class="ab" onclick={openDist}><Icon name="swap" size={17} />{_t('Разложить')}{#if badge > 0}<span class="bd">{fmt(badge)}</span>{/if}</button>
    </div>

    <div class="byr">{@render bysw()}</div>
    {#each glist as [h, l] (h)}{@render group(h, l)}{/each}

    {#if out.length}
      <h2>{_t('Вне плана')}<span><b>{fmt(sum(out, 'fact'))}</b> ₴</span></h2>
      <div class="grp">{#each out as c (c.id)}<button class="r" onclick={() => openCatOps(c, ym)}><div class="ic re"><Icon name={c.icon} size={17} /></div><div class="m"><b>{c.name}</b><small>{c.debt ? _t('погашение долга') : _t('без плана')}</small></div><div class="rt o">−{fmt(c.fact)} ₴</div></button>{/each}</div>
    {/if}

    <h2>{_t('Доходы')}<span><b>{fmt(sum(inc, 'fact'))}</b> {_t('из')} {fmt(sum(inc, 'plan'))} ₴</span></h2>
    <div class="grp">{#each incGroups as x (x.g)}
      <button class="r" onclick={openDist}>
        <div class="ic"><Icon name={x.g === 'Аванс' ? 'card' : x.g === 'Зарплата' ? 'wallet' : 'swap'} size={17} /></div>
        <div class="m"><b>{_t(x.g)}</b><small>{ym === cur && x.free > 0 ? _t('не распределено ') + fmt(x.free) + ' ₴' : x.l.map((c) => c.name).slice(0, 3).join(', ')}</small></div>
        <div class="rt">{#if x.got > 0 && x.got >= x.plan}<span class="ok">✓ {fmt(x.got)} ₴</span>{:else if x.got > 0}{fmt(x.got)} ₴<small>{_t('из')} {fmt(x.plan)}</small>{:else}<span class="mu">{fmt(x.plan)} ₴</span><small>{_t('ожидается')}</small>{/if}</div>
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
  .byr { display: flex; justify-content: flex-end; margin: 0 6px 10px; }
  .byw { display: flex; align-items: center; gap: 10px; }
  .bys { flex: none; display: inline-flex; background: var(--fill, rgba(255,255,255,.06)); border-radius: 9px; padding: 2px; text-transform: none; letter-spacing: 0; }
  .bys button { white-space: nowrap; flex: none; font: inherit; font-size: 12px; font-weight: 600; color: var(--muted, #9A917B); background: none; border: 0; padding: 4px 10px; border-radius: 7px; cursor: pointer; }
  .bys button.on { color: #1a1408; background: linear-gradient(160deg, #EBC77A, #B8862C); }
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
  .head { display: flex; align-items: flex-end; gap: 10px; padding: 0 4px 14px; }
  .ht { flex: 1; min-width: 0; }
  .eb { font-size: 12.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #E8C277; white-space: nowrap; }
  .dk { display: flex; align-items: center; gap: 10px; }
  .pk { position: relative; }
  .pk .mp { height: 38px; padding: 0 16px; border-radius: 19px; background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); color: #F4EEDD; font-weight: 500; }
  .pk .mp :global(svg) { color: #E8C277; }
  .pk .pop { background: #15120C; backdrop-filter: none; -webkit-backdrop-filter: none; box-shadow: 0 16px 40px rgba(0,0,0,.6), inset 0 0 0 .5px rgba(232,194,119,.3); }
  .btn { position: relative; display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; font-weight: 500;
    background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); color: #F4EEDD; white-space: nowrap; }
  .btn :global(svg) { color: #E8C277; }
  .btn.gold { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; font-weight: 700; box-shadow: 0 6px 20px -6px rgba(232,194,119,.6), inset 0 1px 0 rgba(255,255,255,.6); }
  .btn.gold :global(svg) { color: #1a150d; }
  .bd2 { padding: 1px 8px; border-radius: 10px; background: #FF8A7E; color: #1a0d0b; font-size: 12px; font-weight: 700; }
  .dg { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; align-items: stretch; color: #F4EEDD; }
  .c5 { grid-column: span 5; min-width: 0; } .c7 { grid-column: span 7; min-width: 0; } .c12 { grid-column: 1 / -1; min-width: 0; }
  .neg { color: #FF8A7E !important; } .pos { color: #7ED08A; } .warn { color: #F6C979; } .gd { color: #E8C277 !important; }
  .dg .mu { color: #9A917B; }
  .lux { position: relative; border-radius: 26px; padding: 18px 22px; color: #F4EEDD; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); }
  @keyframes gx { from { transform: scaleX(0); } }
  @keyframes dr { from { stroke-dasharray: 0 100; } }
  .arc { animation: dr 1.2s cubic-bezier(.2,.8,.2,1) .2s both; }
  /* герой: потрачено, полоса с чертой «сегодня», темп и три цифры */
  .hero { padding: 18px 22px; display: flex; flex-direction: column; }
  .bvl { position: relative; display: flex; align-items: baseline; gap: 12px; margin-top: 6px; }
  .bvl .v { font-size: 42px; }
  .bvl .mu { font-size: 14px; }
  .bar0 { position: relative; height: 12px; border-radius: 99px; background: rgba(255,255,255,.07); margin-top: 32px; }
  .bar0 i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg, #B8892B, #F6E3A1); box-shadow: 0 0 14px rgba(232,194,119,.5); transform-origin: left; animation: gx 1.2s cubic-bezier(.2,.8,.2,1) .2s both; }
  .bar0 i.ov { background: linear-gradient(90deg, #B4574A, #FF9F93); box-shadow: 0 0 14px rgba(255,138,126,.4); }
  .bar0 em { position: absolute; top: -5px; bottom: -5px; width: 2px; margin-left: -1px; border-radius: 2px; background: #F4EEDD; }
  .bar0 span { position: absolute; top: -24px; transform: translateX(-50%); font-size: 11.5px; color: #F4EEDD; white-space: nowrap; }
  .bar0 span.rt { transform: translateX(-100%); } .bar0 span.lf { transform: none; }
  .pn { position: relative; margin-top: 12px; font-size: 13px; }
  .st3 { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: auto -22px -18px; padding-top: 0; border-top: .5px solid rgba(232,194,119,.16); }
  .hero .pn { margin-bottom: 16px; }
  .st3 div { padding: 12px 22px; min-width: 0; } .st3 div + div { border-left: .5px solid rgba(232,194,119,.16); }
  .st3 span { display: block; font-size: 12px; color: #9A917B; white-space: nowrap; } .st3 b { font-size: 17px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  /* исполнение плана: двойное кольцо */
  .lt { display: flex; align-items: baseline; gap: 10px; }
  .lt h3 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; }
  .gt { font-size: 26px; font-weight: 700; background: linear-gradient(100deg, #B8892B 0%, #F6E3A1 45%, #FFF6D6 60%, #E8C277 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .ex { display: flex; flex-direction: column; gap: 12px; }
  .dn { display: flex; align-items: center; gap: 20px; }
  .dn svg { flex: none; }
  .lgd { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 14px; }
  .lr { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; column-gap: 10px; row-gap: 2px; align-items: center; font-size: 14px; }
  .lr i { width: 10px; height: 10px; border-radius: 50%; }
  .lr span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #cfc8b3; }
  .lr small { grid-column: 2 / -1; font-size: 12px; color: #7D7560; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .al { margin-top: auto; display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 12px; border-radius: 12px; background: rgba(255,138,126,.1); box-shadow: inset 0 0 0 .5px rgba(255,138,126,.35); font-size: 13px; white-space: nowrap; text-align: left; }
  .al span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: #F4EEDD; }
  .al.ok { background: rgba(48,209,88,.08); box-shadow: inset 0 0 0 .5px rgba(126,208,138,.35); } .al.ok b { color: #7ED08A; } .al.ok span { color: #cfe9d3; }
  /* единая таблица категорий */
  .ct { padding: 6px 0 8px; }
  .tr { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 2fr) 110px 110px 136px; align-items: center; gap: 16px; padding: 0 22px; min-height: 54px; width: 100%; text-align: left; }
  .tr > :nth-child(n + 3) { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .tr.th { min-height: 40px; font-size: 11.5px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: #9A917B; }
  .tr.th > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tr.gp { min-height: 40px; font-size: 12.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #E8C277; border-top: .5px solid rgba(232,194,119,.22); background: rgba(232,194,119,.04); }
  .tr.gp.ob { color: #FF8A7E; }
  .tr.rw { border-top: .5px solid rgba(255,255,255,.06); transition: background .15s; }
  .tr.rw:hover { background: rgba(232,194,119,.05); }
  .nm { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .ci { width: 32px; height: 32px; border-radius: 10px; flex: none; display: grid; place-items: center; color: #F0CB82; background: rgba(240,203,130,.14); }
  .ci.re { color: #FF8A7E; background: rgba(255,138,126,.12); }
  .nt2 { min-width: 0; display: flex; flex-direction: column; }
  .nt2 b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nt2 small { font-size: 12px; color: #7D7560; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nt2 small.w { color: #F6C979; } .nt2 small.o { color: #FF8A7E; } .nt2 small.g { color: #7ED08A; }
  .bl { position: relative; height: 10px; border-radius: 99px; background: rgba(255,255,255,.07); }
  .bl i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg, #C99A3C, #F6E3A1); transform-origin: left; animation: gx 1s cubic-bezier(.2,.8,.2,1) .3s both; }
  .bl i.f { background: linear-gradient(90deg, #D98A3A, #F6C979); } .bl i.o { background: linear-gradient(90deg, #B4574A, #FF9F93); }
  .bl em { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: 2px; background: #F4EEDD; opacity: .7; }
  .bl u { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(0,0,0,.6); }
  /* доходы */
  .ih { display: flex; align-items: baseline; gap: 12px; padding: 4px 4px 0; }
  .ih h3 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; }
  .ih .mu { font-size: 13px; }
  .inc { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 14px; align-items: center; min-width: 0; text-align: left; transition: box-shadow .2s; }
  .inc:hover, .inc.hl { box-shadow: inset 0 0 0 1px rgba(232,194,119,.55), 0 18px 40px rgba(184,134,44,.07); }
  .iw { display: flex; flex-direction: column; min-width: 0; }
  .il { font-size: 13px; color: #9A917B; }
  .iv { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .iv b { font-size: 20px; } .iv .mu { font-size: 13px; }
  .iw small { font-size: 12px; color: #7D7560; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 1279px) {
    .c5, .c7 { grid-column: 1 / -1; }
    .dk { gap: 8px; } .dk .btn { padding: 0 13px; } .dk .btn :global(svg) { display: none; }
    .tr { grid-template-columns: minmax(224px, 1.6fr) minmax(0, 1fr) 92px 92px 110px; gap: 12px; padding: 0 18px; }
    .tr.th { letter-spacing: .02em; } .bys button { padding: 4px 8px; }
    .wd { display: none; }
    .inc { grid-template-columns: 38px minmax(0, 1fr); gap: 12px; padding: 16px 18px; } .inc svg { width: 38px; height: 38px; }
  }
</style>
