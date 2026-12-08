<script>
  import { _t } from '../lib/i18n.js';
  // Аналитика на компьютере: сводка (обзор и главное из финансового отчёта), счета и остатки, движение денег, траты по категориям и план с фактом.
  // Любая сумма кликабельна: показывает операции, из которых сложилась. Всё выгружается в Excel одним файлом
  import { onMount, untrack } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import { dr } from '../desk/drill.svelte.js';
  import AnSummary from '../desk/AnSummary.svelte';
  import AnPivot from '../desk/AnPivot.svelte';
  import { loadReportData } from '../lib/analytics.js';
  import { buildReport, periodOf, dayKey, ymOf, FULL, ruDate, daysIn } from '../lib/report.js';
  import { osv, dds, monthsOf } from '../lib/books.js';
  import { cubeSheet, readCfg } from '../lib/cube.js';
  import { booksFile, booksName } from '../lib/booksXlsx.js';
  import { giveFile } from '../lib/download.js';
  import { anGo } from '../lib/analytics.svelte.js';
  import { oc } from '../lib/opcard.svelte.js';
  import { keys } from '../lib/desktop.svelte.js';
  import { fmt } from '../lib/format.js';

  const TABS = [['sum', _t('Сводка')], ['osv', _t('Счета и остатки')], ['dds', _t('Движение денег')], ['pivot', _t('По категориям')], ['plan', _t('План и факт')]];
  const KINDS = [['m', _t('Месяц')], ['q', _t('Квартал')], ['y', _t('Год')], ['r', _t('Свой')]];
  const COL = ['#F2D27F', '#D9A542', '#B8862C', '#8F6A22', '#E9A07A', '#7FC29B', '#6E6A5E'];
  const today = dayKey(new Date());
  const nowYm = ymOf(today);

  let raw = $state.raw(null), err = $state('');
  let tab = $state('sum'), kind = $state('m');
  let pick = $state({ m: nowYm, q: Math.floor(nowYm / 12) * 4 + Math.floor((nowYm % 12) / 3), y: Math.floor(nowYm / 12) });
  let from = $state(today.slice(0, 8) + '01'), to = $state(today);
  let avg = $state(true); // план-факт за несколько месяцев: суммы или в среднем за месяц
  let xl = $state('');

  async function load() {
    err = '';
    try { raw = await loadReportData(); } catch (e) { if (!raw) err = e.message || _t('Не удалось загрузить'); }
  }
  onMount(load);
  // пришли из «Бюджета» по «Свой период»: сразу план-факт с выбором дат
  $effect(() => { if (anGo.plan) untrack(() => { tab = 'plan'; kind = 'r'; anGo.plan = false; }); });
  // после правки операции или импорта считаем заново
  let wasCard = false;
  $effect(() => { const o = oc.open; untrack(() => { if (wasCard && !o) setTimeout(load, 600); wasCard = o && oc.key === 'books.ops'; }); });
  $effect(() => { if (keys.changed) untrack(load); });

  const firstYm = $derived(raw ? raw.ops.reduce((m, o) => Math.min(m, ymOf(dayKey(o.date))), nowYm) : nowYm);
  const choices = $derived.by(() => {
    const l = [];
    const q = (ym) => Math.floor(ym / 12) * 4 + Math.floor((ym % 12) / 3);
    if (kind === 'm') for (let v = nowYm; v >= firstYm; v--) l.push([v, `${FULL[v % 12]} ${Math.floor(v / 12)}`]);
    if (kind === 'q') for (let v = q(nowYm); v >= q(firstYm); v--) l.push([v, _t('{a} квартал {b}', { a: (v % 4) + 1, b: Math.floor(v / 4) })]);
    if (kind === 'y') for (let v = Math.floor(nowYm / 12); v >= Math.floor(firstYm / 12); v--) l.push([v, _t('{a} год', { a: v })]);
    return l;
  });
  const period = $derived(periodOf(kind, pick[kind], from || today, to || today));
  const months = $derived(monthsOf(period));
  const O = $derived(raw ? osv(raw, period, today) : null);
  const D = $derived(raw ? dds(raw, months, today) : null);
  const R = $derived(raw && (tab === 'plan' || tab === 'sum' || tab === 'osv') ? buildReport(raw, period) : null);
  const plan = $derived(R?.plan);
  // план-факт: делитель для «в среднем за месяц» (по месяцам, где у категории был план)
  const many = $derived(!!plan && plan.span > 1);
  // месяцы периода, за которые уже есть данные: на них делим факт в режиме «в среднем»
  const act = $derived(Math.max(1, Math.min(ymOf(period.to), nowYm) - Math.max(ymOf(period.from), firstYm) + 1));
  // план-факт для показа: суммы за период или средний месяц
  // средний план = план ÷ месяцы, где он задан; средний факт = все траты категории ÷ месяцы с данными
  const pv = $derived.by(() => {
    if (!plan) return null;
    const on = avg && many;
    const rows = plan.rows.map((x) => {
      const pl = on ? (x.plan ? Math.round(x.plan / Math.max(1, x.months)) : 0) : x.plan;
      const fa = on ? Math.round((x.fact + (x.plan ? x.extra : 0)) / act) : x.fact;
      return { ...x, plan: pl, fact: fa, left: pl - fa, used: pl > 0 ? Math.round((fa / pl) * 100) : 0, extra: on ? 0 : x.extra };
    });
    const pr = rows.filter((x) => x.plan > 0);
    const total = pr.reduce((t, x) => t + x.plan, 0), fact = pr.reduce((t, x) => t + x.fact, 0);
    return { on, rows, total, fact,
      saved: pr.reduce((t, x) => t + Math.max(0, x.left), 0), over: pr.reduce((t, x) => t + Math.max(0, -x.left), 0),
      off: rows.filter((x) => !x.plan).reduce((t, x) => t + x.fact, 0) + (on ? 0 : pr.reduce((t, x) => t + x.extra, 0)) };
  });
  // сколько периода прошло (для риски «сегодня»), только если период идёт сейчас
  const pace = $derived(today >= period.from && today <= period.to ? Math.round((daysIn(period.from, today) / daysIn(period.from, period.to)) * 100) : null);
  const daysLeft = $derived(today >= period.from && today <= period.to ? daysIn(today, period.to) : 0);
  const span = $derived(months.length > 1 ? `${months[0].label} – ${months.at(-1).label}` : months[0]?.label ?? period.label);
  const step = (d) => { const i = choices.findIndex((c) => c[0] === pick[kind]); const n = choices[i - d]; if (n) pick[kind] = n[0]; };

  const money = (v, d = 0) => (v < 0 ? '−' : '') + fmt(Math.abs(v), d);
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 0);
  const cur = (c) => ({ UAH: '₴', USD: '$', EUR: '€' })[c] ?? c;
  const open = (title, ops, signedList = false) => { if (ops?.length) dr.drill = { title, ops, signed: signedList }; };

  // счета и остатки: мост «было → пришло → ушло → стало» и переводы между своими счетами
  const GC = { card: '#E8C277', env: '#B8862C', debt: '#FF8A7E', fx: '#7ED08A' };
  const wf = $derived.by(() => {
    if (!O) return { bars: [], tr: 0 };
    const home = O.groups.filter((g) => g.key !== 'fx').flatMap((g) => g.list);
    const ids = new Set(home.map((x) => x.id));
    const tr = home.flatMap((x) => x.ops).filter((o) => o.action === 'TRANSFER' && o.part > 0 && ids.has(o.from_account_id)).reduce((t, o) => t + o.part, 0);
    // переводы между своими счетами — не доход и не расход: в мосту их нет
    const { start: S, end: E } = O.total, I = Math.max(0, O.total.inc - tr), X = Math.max(0, O.total.out - tr);
    const lo = Math.min(0, S, E, S + I - X), hi = Math.max(S + I, S, E, 1);
    const sc = (hi - lo) * 1.1, p = (v) => ((v - lo) / sc) * 100;
    const fb = (v) => fmt(Math.round(v), 0);
    return { tr, bars: [
      { n: _t('Было {a}', { a: ruDate(O.from).slice(0, 5) }), b: p(Math.min(0, S)), h: (Math.abs(S) / sc) * 100, top: p(Math.max(0, S)), v: `${money(S)} ₴`, bg: 'linear-gradient(180deg,rgba(232,194,119,.6),rgba(140,100,30,.35))', sh: 'none', c: '#F4EEDD', cl: p(S) },
      { n: _t('Пришло'), b: p(S), h: (I / sc) * 100, top: p(S + I), v: '+' + fb(I), bg: 'linear-gradient(180deg,#9BE3A6,#3F9A57)', sh: '0 0 18px rgba(126,208,138,.35)', c: '#7ED08A', cl: p(S + I) },
      { n: _t('Ушло'), b: p(S + I - X), h: (X / sc) * 100, top: p(S + I), v: '−' + fb(X), bg: 'linear-gradient(180deg,#FF9F93,#B4574A)', sh: '0 0 18px rgba(255,138,126,.3)', c: '#FF8A7E', cl: p(E) },
      { n: _t('Стало {a}', { a: ruDate(O.to).slice(0, 5) }), b: p(Math.min(0, E)), h: (Math.abs(E) / sc) * 100, top: p(Math.max(0, E)), v: `${money(E)} ₴`, bg: 'linear-gradient(180deg,#FFF6D6,#D9A93F)', sh: '0 0 24px rgba(232,194,119,.45)', c: '#F6E3A1', cl: 0 }] };
  });
  const dMax = $derived(O ? Math.max(1, ...O.groups.flatMap((g) => g.list.map((x) => Math.abs(x.end - x.start)))) : 1);
  const dw = (d) => Math.min(50, (Math.abs(d) / dMax) * 50);
  // движение денег: столбики вверх (пришло) и вниз (ушло), линия — чистый поток
  const kfmt = (v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : String(Math.round(v)));
  const fl = $derived.by(() => {
    if (!D) return { cols: [], pts: '', best: null };
    const mx = Math.max(1, ...D.inflow.values, ...D.outflow.values) * 1.08;
    const n = months.length, nm = Math.max(1, ...D.net.map(Math.abs));
    const cols = months.map((m, i) => ({ label: m.label, inc: D.inflow.values[i], out: D.outflow.values[i], u: (D.inflow.values[i] / mx) * 44, d: (D.outflow.values[i] / mx) * 44, iv: kfmt(D.inflow.values[i]), ov: kfmt(D.outflow.values[i]) }));
    const pts = D.net.map((v, i) => `${(((i + 0.5) / n) * 100).toFixed(2)},${(50 - (v / nm) * 30).toFixed(2)}`).join(' ');
    const bi = n > 1 ? D.net.indexOf(Math.max(...D.net)) : -1;
    return { cols, pts, best: bi >= 0 ? { label: FULL[months[bi].ym % 12].toLowerCase(), v: D.net[bi] } : null };
  });

  async function excel() {
    if (!raw || xl === 'busy') return;
    xl = 'busy';
    try {
      const bytes = booksFile({ period, osv: O, dds: D, pivot: cubeSheet(raw, period, months, readCfg().cur), plan: buildReport(raw, period).plan });
      await giveFile(bytes, booksName(period), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      xl = 'done';
    } catch { xl = 'fail'; }
    setTimeout(() => (xl = ''), 2400);
  }
</script>

<section>
  <div class="head rise">
    <div class="tl"><div class="sub">{period.label}</div><h1 class="large-title">{_t('Аналитика')}</h1></div>
    <div class="per">
      <div class="kinds">{#each KINDS as [k, t] (k)}<button class:on={kind === k} onclick={() => (kind = k)}>{t}</button>{/each}</div>
      {#if kind === 'r'}
        <div class="rg"><input type="date" bind:value={from} max={today} aria-label={_t('С даты')} /><span>—</span><input type="date" bind:value={to} max={today} aria-label={_t('По дату')} /></div>
      {:else}
      <button class="ar" aria-label={_t('Раньше')} disabled={choices.findIndex((c) => c[0] === pick[kind]) >= choices.length - 1} onclick={() => step(-1)}><Icon name="chevron" size={16} /></button>
      <select value={pick[kind]} onchange={(e) => (pick[kind] = Number(e.currentTarget.value))} aria-label={_t('Период')}>
        {#each choices as [v, t] (v)}<option value={v}>{t}</option>{/each}
      </select>
      <button class="ar nx" aria-label={_t('Позже')} disabled={choices.findIndex((c) => c[0] === pick[kind]) <= 0} onclick={() => step(1)}><Icon name="chevron" size={16} /></button>
      {/if}
    </div>
    <div class="db">
      <button class="btn gold" disabled={!raw} onclick={excel}>{xl === 'busy' ? _t('Собираю…') : xl === 'done' ? _t('Готово') : xl === 'fail' ? _t('Не получилось') : _t('Экспорт в Excel')}</button>
    </div>
  </div>

  <div class="tabs rise" role="tablist">
    {#each TABS as [k, t] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{t}</button>{/each}
  </div>

  {#if err}
    <p class="msg">{err}</p>
  {:else if !raw}
    <p class="msg">{_t('Считаю…')}</p>
  {:else if tab === 'sum'}
    {#key period.from + period.to}<AnSummary r={R} {open} />{/key}
  {:else if tab === 'osv'}
    <div class="dg2">
      <div class="hero wfc rise">
        <i class="au"></i>
        <div class="tt in rel"><h2>{_t('Сколько было и сколько стало')}</h2><span class="hm">{ruDate(O.from)} — {ruDate(O.to)} · {_t('счета в гривне, без переводов между ними')}</span></div>
        <div class="wf">
          {#each wf.bars as w, i (w.n)}
            <div>
              <span class="b" style:bottom="{w.b}%" style:height="{Math.max(0.6, w.h)}%" style:background={w.bg} style:box-shadow={w.sh} style:animation-delay="{i * 0.25}s"></span>
              <span class="v" style:bottom="calc({w.top}% + 8px)" style:color={w.c} style:animation-delay="{i * 0.25 + 0.3}s">{w.v}</span>
              <span class="lb">{w.n}</span>
              {#if i < 3}<span class="cn" style:bottom="{w.cl}%"></span>{/if}
            </div>
          {/each}
        </div>
      </div>
      <div class="lux side rise">
        <h2>{_t('За период')}</h2>
        <div class="st"><span>{_t('Изменение')}</span><b class:pos={O.total.end - O.total.start > 0} class:neg={O.total.end - O.total.start < 0}>{signed(O.total.end - O.total.start)} ₴</b>{#if O.total.start > 0}<small>{signed(Math.round(((O.total.end - O.total.start) / O.total.start) * 100))}% {_t('к остатку на')} {ruDate(O.from)}</small>{/if}</div>
        <div class="st"><span title={_t('Без переводов между своими счетами')}>{_t('Без переводов между счетами')}</span><div class="kv2"><span>{_t('Пришло')}</span><b class="pos">+{fmt(Math.max(0, O.total.inc - wf.tr), 0)} ₴</b></div><div class="kv2"><span>{_t('Ушло')}</span><b>−{fmt(Math.max(0, O.total.out - wf.tr), 0)} ₴</b></div></div>
        <div class="st"><span title={_t('Переводы между своими счетами')}>{_t('Переводы между счетами')}</span><b>{fmt(wf.tr, 0)} ₴</b><small>{_t('на итог не влияют')}</small></div>
      </div>
    </div>
    <div class="tb rise">
      <div class="g osv th"><span>{_t('Счёт')}</span><span>{_t('На')} {ruDate(O.from)}</span><span>{_t('Пришло')}</span><span>{_t('Ушло')}</span><span>{_t('Изменение')}</span><span>{_t('На')} {ruDate(O.to)}</span></div>
      {#each O.groups as g, gi (g.key)}
        <div class="g osv grp"><span class="gn"><i style:background={GC[g.key]}></i>{g.name}<small>· {g.list.length}</small></span></div>
        {#each g.list as x (x.id)}
          {@const d = x.end - x.start}
          <div class="g osv rw">
            <span class="nm"><i class="in2" style:color={GC[g.key]}>{x.name.slice(0, 1).toUpperCase()}</i><span class="ell">{x.name}</span></span>
            <span class="mu">{money(x.start, 2)} {cur(x.currency)}</span>
            <button class="pos" disabled={!x.inc} onclick={() => open(_t('{a}: пришло', { a: x.name }), x.ops.filter((o) => o.part > 0), true)}>{x.inc ? '+' + fmt(x.inc, 2) : '–'}</button>
            <button disabled={!x.out} onclick={() => open(_t('{a}: ушло', { a: x.name }), x.ops.filter((o) => o.part < 0), true)}>{x.out ? '−' + fmt(x.out, 2) : '–'}</button>
            <span class="dv"><span class="tr"><i style:left="{d >= 0 ? 50 : 50 - dw(d)}%" style:width="{dw(d)}%" style:background={d > 0 ? '#7ED08A' : d < 0 ? '#FF8A7E' : '#5A5444'}></i></span><small class:pos={d > 0} class:neg={d < 0}>{Math.abs(d) < 0.005 ? '0' : signed(d)}</small></span>
            <b>{money(x.end, 2)} {cur(x.currency)}</b>
          </div>
        {/each}
        {#if g.total && g.list.length > 1}
          {@const gd = g.total.end - g.total.start}
          <div class="g osv sum"><span>{_t('Итого')}: {g.name.toLowerCase()}</span><span>{money(g.total.start, 2)}</span><span class="pos">{g.total.inc ? '+' + fmt(g.total.inc, 2) : '–'}</span><span>{g.total.out ? '−' + fmt(g.total.out, 2) : '–'}</span><span class:pos={gd > 0} class:neg={gd < 0}>{signed(gd)}</span><b>{money(g.total.end, 2)} ₴</b></div>
        {/if}
      {/each}
      <div class="g osv tot"><span>{_t('Итого в гривне')}</span><span>{money(O.total.start, 2)}</span><span>+{fmt(O.total.inc, 2)}</span><span>−{fmt(O.total.out, 2)}</span><span>{signed(O.total.end - O.total.start)}</span><b>{money(O.total.end, 2)} ₴</b></div>
    </div>
    <p class="note">{_t('Переводы между своими счетами дают одинаковый «пришло» и «ушло»: на итог они не влияют. Валютные счета — в своей валюте, в итог не входят. Клик по сумме покажет операции.')}</p>
  {:else if tab === 'dds'}
    <div class="dg2">
      <div class="lux flc rise">
        <div class="tt in"><h2>{_t('Пришло и ушло по месяцам')}</h2><span>{_t('линия — чистый поток')}</span></div>
        <div class="fl2" style:--n={months.length}>
          <div class="ax0"></div>
          {#each fl.cols as c, i (c.label)}
            <div class="m">
              <span class="up" style:height="{c.u}%" style:animation-delay="{i * 80}ms" title={_t('Пришло: {a} ₴', { a: fmt(c.inc, 0) })}></span>
              <span class="dn" style:height="{c.d}%" style:animation-delay="{i * 80}ms" title={_t('Ушло: {a} ₴', { a: fmt(c.out, 0) })}></span>
              <span class="nv pos" style:bottom="calc(50% + {c.u}% + 6px)">+{c.iv}</span>
              <span class="nv ov" style:top="calc(50% + {c.d}% + 6px)">−{c.ov}</span>
              <span class="lbl">{c.label}</span>
            </div>
          {/each}
          {#if fl.cols.length > 1}<svg class="nl" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={fl.pts} fill="none" stroke="#FFF6D6" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" /></svg>{/if}
        </div>
        <div class="lg2"><span><i style:background="#7ED08A"></i>{_t('Пришло')}</span><span><i style:background="#E8C277"></i>{_t('Ушло')}</span>{#if fl.cols.length > 1}<span><i style:background="#FFF6D6"></i>{_t('Чистый поток')}</span>{/if}</div>
      </div>
      <div class="lux side rise">
        <h2>{span}</h2>
        <div class="st f"><span>{_t('Пришло')}</span><b class="pos">+{fmt(D.inflow.total, 0)} ₴</b><small>{_t('в среднем')} {fmt(D.inflow.total / months.length, 0)} ₴ {_t('в месяц')}</small></div>
        <div class="st f"><span>{_t('Ушло')}</span><b>−{fmt(D.outflow.total, 0)} ₴</b><small>{_t('в среднем')} {fmt(D.outflow.total / months.length, 0)} ₴ {_t('в месяц')}</small></div>
        <div class="st f gl"><span>{_t('Чистый поток')}</span><b class="gtx" class:neg={D.netTotal < 0}>{signed(D.netTotal)} ₴</b><small>{fl.best ? _t('лучший — {a}, {b} ₴', { a: fl.best.label, b: signed(fl.best.v) }) : _t('было {a} ₴, стало {b} ₴', { a: money(D.opening[0]), b: money(D.closing.at(-1)) })}</small></div>
      </div>
    </div>
    <div class="tb">
      <div class="tt"><h2>{_t('Движение денег по месяцам')}</h2><span>{_t('строки — категории; клик по сумме покажет операции')}</span></div>
      <div class="g mx th" style:--n={months.length}><span>{_t('Статья')}</span>{#each months as m (m.ym)}<span>{m.label}</span>{/each}<span>{_t('Итого')}</span></div>
      <div class="g mx sum" style:--n={months.length}><span>{_t('Остаток на начало')}</span>{#each D.opening as v, i (i)}<span>{money(v)}</span>{/each}<span>{money(D.opening[0])}</span></div>
      <div class="g mx grp" style:--n={months.length}><span>{_t('Пришло')}</span>{#each D.inflow.values as v, i (i)}<span class="pos">{v ? '+' + fmt(v, 0) : '–'}</span>{/each}<b class="pos">+{fmt(D.inflow.total, 0)}</b></div>
      {#each D.inflow.list as e (e.id)}
        <div class="g mx rw" style:--n={months.length}><span class="nm">{e.name}</span>{#each e.values as v, i (i)}<button disabled={!v} onclick={() => open(`${e.name} · ${months[i].label}`, e.ops[i])}>{v ? fmt(v, 0) : '–'}</button>{/each}<b>{fmt(e.total, 0)}</b></div>
      {/each}
      <div class="g mx grp" style:--n={months.length}><span>{_t('Ушло')}</span>{#each D.outflow.values as v, i (i)}<span>{v ? '−' + fmt(v, 0) : '–'}</span>{/each}<b>−{fmt(D.outflow.total, 0)}</b></div>
      {#each D.outflow.list as e (e.id)}
        <div class="g mx rw" style:--n={months.length}><span class="nm">{e.name}</span>{#each e.values as v, i (i)}<button disabled={!v} onclick={() => open(`${e.name} · ${months[i].label}`, e.ops[i])}>{v ? fmt(v, 0) : '–'}</button>{/each}<b>{fmt(e.total, 0)}</b></div>
      {/each}
      <div class="g mx tot" style:--n={months.length}><span>{_t('Чистый поток')}</span>{#each D.net as v, i (i)}<span class:neg={v < 0}>{signed(v)}</span>{/each}<b class:neg={D.netTotal < 0}>{signed(D.netTotal)}</b></div>
      <div class="g mx sum" style:--n={months.length}><span>{_t('Остаток на конец')}</span>{#each D.closing as v, i (i)}<span>{money(v)}</span>{/each}<b>{money(D.closing.at(-1))}</b></div>
    </div>
  {:else if tab === 'pivot'}
    <AnPivot {raw} {period} {months} {open} />
  {:else if tab === 'plan'}
    {#if !plan?.rows.length}
      <p class="msg">{_t('За')} {period.label.toLowerCase()} {_t('нет ни плана, ни расходов')}</p>
    {:else}
      {#if many}
        <div class="pm"><span>{plan.span} {_t('мес. в периоде · показывать')}</span><div class="kinds"><button class:on={avg} onclick={() => (avg = true)}>{_t('В среднем за месяц')}</button><button class:on={!avg} onclick={() => (avg = false)}>{_t('Сумма за период')}</button></div></div>
      {/if}
      {@const sp = pv.total ? Math.round((pv.fact / pv.total) * 100) : 0}
      <div class="dg2 pl2">
        <div class="hero phc rise">
          <i class="au"></i>
          <div class="cap rel"><span class="dot"></span>{pv.on ? _t('Средний месяц') : _t('План')} · {period.label.toLowerCase()}{#if pace != null} · {_t('прошло')} {pace}% {_t('периода')}{/if}</div>
          <div class="ph rel">
            <div class="ring">
              <svg viewBox="0 0 120 120" width="140" height="140" aria-hidden="true">
                <defs><linearGradient id="an-pg" x1="0" x2="1"><stop offset="0" stop-color="#FFF6D6" /><stop offset="1" stop-color="#D9A93F" /></linearGradient></defs>
                <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(232,194,119,.14)" stroke-width="11" />
                <circle class="arcp" cx="60" cy="60" r="50" fill="none" pathLength="100" stroke={sp > 100 ? '#FF8A7E' : 'url(#an-pg)'} stroke-width="11" stroke-linecap="round" stroke-dasharray="{Math.max(0.5, Math.min(100, sp))} 100" />
                {#if pace != null}<line x1="103" y1="60" x2="117" y2="60" stroke="#FFF6D6" stroke-width="2" stroke-linecap="round" transform="rotate({pace * 3.6} 60 60)" />{/if}
              </svg>
              <div class="rcv"><b class:gtx={sp <= 100} class:neg={sp > 100}>{sp}%</b><small>{_t('потрачено')}</small></div>
            </div>
            <div class="pk">
              <div class="kv2"><i style:background="#E8C277"></i><span>{_t('Потрачено')}</span><b>{fmt(pv.fact, 0)} ₴</b></div>
              <div class="kv2"><i style:background="#6E6A5E"></i><span>{_t('План')}</span><b>{fmt(pv.total, 0)} ₴</b></div>
              {#if pace != null}<div class="kv2"><i style:background="#FFF6D6"></i><span>{_t('Прошло времени')}</span><b>{pace}%</b></div>{/if}
            </div>
          </div>
          <div class="pnote rel" class:bad={pace != null ? sp > pace + 5 : sp > 100}>{pace != null ? (sp > pace + 5 ? _t('Быстрее плана: прошло {a}% периода, потрачено {b}%', { a: pace, b: sp }) : _t('В темпе: прошло {a}% периода, потрачено {b}%', { a: pace, b: sp })) : sp > 100 ? _t('План превышен на {a} ₴', { a: fmt(pv.fact - pv.total, 0) }) : _t('План выполнен: потрачено {a}%', { a: sp })}</div>
        </div>
        <div class="lux side sum4 rise">
          <div class="tt in"><h2>{_t('Итоги по плану')}</h2><span>{_t('клик по факту — операции')}</span></div>
          <div class="st"><span>{_t('Осталось по плану')}</span><b>{fmt(Math.max(0, pv.total - pv.fact), 0)} ₴</b><small>{pace != null && plan.span === 1 && daysLeft > 0 ? _t('это {a} ₴ в день', { a: fmt(Math.max(0, pv.total - pv.fact) / daysLeft, 0) }) : _t('не потрачено из плана')}</small></div>
          <div class="st"><span>{_t('Сэкономлено')}{pv.on ? _t(' в мес.') : ''}</span><b class="pos">{fmt(pv.saved, 0)} ₴</b><small>{pv.rows.filter((x) => x.plan && x.left > 0).length} {_t('кат. ниже плана')}</small></div>
          <div class="st"><span>{_t('Перерасход')}{pv.on ? _t(' в мес.') : ''}</span><b class:neg={pv.over > 0}>{fmt(pv.over, 0)} ₴</b><small class="ell">{pv.rows.filter((x) => x.plan && x.left < 0).map((x) => x.name).slice(0, 3).join(', ') || _t('нет')}</small></div>
          <div class="st"><span>{_t('Вне плана')}{pv.on ? _t(' в мес.') : ''}</span><b style:color="#F6C979">{fmt(pv.off, 0)} ₴</b><small class="ell">{pv.rows.filter((x) => !x.plan).map((x) => x.name).slice(0, 3).join(', ') || _t('нет')}</small></div>
        </div>
      </div>
      <div class="tb">
        <div class="tt"><h2>{_t('План и факт по категориям')}</h2><span>{period.label}</span></div>
        {#if pv.on}<p class="pn">{_t('Средний месяц: план делится на месяцы, где он задан, а факт — все траты категории за')} {act} {_t('мес. с данными.')}</p>
        {:else if plan.planMonths && plan.planMonths < plan.span}<p class="pn">{_t('План задан на')} {plan.planMonths} {_t('из')} {plan.span} {_t('мес. Факт сравнивается только с этими месяцами, а траты месяцев без плана показаны как «вне плана».')}</p>{/if}
        <div class="g pf th"><span>{_t('Категория')}</span><span>{pv.on ? _t('План в мес.') : _t('План')}</span><span>{pv.on ? _t('Факт в мес.') : _t('Факт')}</span><span>{_t('Осталось')}</span><span>{_t('Исполнение')}{#if pace != null}<i class="wide"> · {_t('риска — сегодня')}</i>{/if}</span></div>
        {#each pv.rows as x (x.id)}
          {@const cat = R.cats.find((c) => c.id === x.id)}
          <div class="g pf rw">
            <span class="nm"><i class="in2">{x.name.slice(0, 1).toUpperCase()}</i><span class="ell">{x.name}</span>{#if !x.plan}<em>{_t('вне плана')}</em>{:else if x.extra}<em title={_t('траты в месяцах, где план не задан')}>+{fmt(x.extra, 0)} {_t('вне плана')}</em>{/if}</span>
            <span class="mu">{x.plan ? fmt(x.plan, 0) : '–'}</span>
            <button disabled={!cat} onclick={() => open(`${x.name} · ${period.label}`, cat?.ops)}>{fmt(x.fact, 0)}</button>
            <span class:pos={x.left > 0} class:neg={x.left < 0}>{x.plan ? signed(x.left) : '–'}</span>
            <span class="ex">{#if x.plan}<span class="pb"><i class:over={x.used > 100} class:fast={x.used <= 100 && pace != null && x.used > pace + 5} style:width="{Math.min(100, x.used)}%"></i>{#if pace != null}<em style:left="{pace}%"></em>{/if}</span><small class:neg={x.used > 100}>{x.used}%</small>{/if}</span>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</section>


<style>
  section { padding: 0 16px 48px; display: flex; flex-direction: column; gap: 16px; }
  .head { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; padding: 33px 4px 0; }
  .head .tl { flex: 1 1 160px; min-width: 0; }
  .head .per, .head .db { padding-bottom: 4px; }
  .sub { font-size: 13px; font-weight: 600; color: #E8C277; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 2px; }
  .db { display: flex; gap: 8px; padding-bottom: 4px; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; font-weight: 600; color: var(--text); background: var(--fill); white-space: nowrap; transition: box-shadow .2s; }
  .btn:hover { box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .55); }
  .btn :global(svg) { color: var(--gold); }
  .btn.gold { min-width: 150px; color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 6px 20px -8px rgba(232, 194, 119, .7), inset 0 1px 0 rgba(255, 255, 255, .6); }
  .btn:disabled { opacity: .5; }
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .tabs, .kinds { display: flex; gap: 2px; padding: 3px; border-radius: 99px; background: var(--fill); }
  .tabs { gap: 4px; padding: 4px; background: rgba(118, 118, 128, .2); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .14); }
  .kinds button.on { color: #F4EEDD; background: rgba(255, 255, 255, .12); box-shadow: none; }
  .tabs button, .kinds button { height: 34px; padding: 0 14px; border-radius: 99px; font-size: 14px; font-weight: 600; color: var(--muted); white-space: nowrap; transition: color .2s, background .2s; }
  .tabs button { padding: 0 20px; }
  .th i.wide { font-style: normal; }
  .tabs button.on { color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 4px 14px -6px rgba(232, 194, 119, .7); }
  .per { display: flex; align-items: center; gap: 6px; }
  .rg { display: flex; align-items: center; gap: 6px; color: var(--muted); }
  .rg input { height: 34px; padding: 0 10px; border-radius: 17px; border: 0; font: inherit; font-size: 14px; font-weight: 600; color: var(--text); background: var(--fill); color-scheme: dark; }
  .rg input:focus { outline: none; box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .7); }
  .pm { display: flex; align-items: center; justify-content: flex-end; gap: 12px; font-size: 13px; color: var(--muted); }
  .ar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: var(--gold); transform: rotate(90deg); }
  .ar.nx { transform: rotate(-90deg); }
  .ar:disabled { opacity: .35; }
  select { height: 38px; min-width: 150px; padding: 0 12px; border: 0; border-radius: 19px; background: var(--fill); color: var(--text); font: inherit; font-size: 14px; font-weight: 600; outline: 0; }
  .msg { text-align: center; color: var(--muted); padding: 40px 0; }
  .note { margin: -4px 6px 0; font-size: 12.5px; color: var(--muted); }

  .lux { position: relative; border-radius: 24px; color: #F4EEDD; background: linear-gradient(155deg, #1d1911, #0c0c0b 70%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .3), inset 0 0 0 .5px rgba(232, 194, 119, .38); }
  .hero { position: relative; border-radius: 24px; color: #F4EEDD; overflow: hidden; background: radial-gradient(120% 140% at 100% 0, rgba(244, 190, 90, .32), transparent 55%), linear-gradient(155deg, #2a2112, #0c0c0b 75%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .45), inset 0 0 0 .5px rgba(232, 194, 119, .6), 0 12px 34px -18px rgba(232, 194, 119, .6); }
  .gtx { background: linear-gradient(100deg, #E8C277, #FFF6D6 50%, #D9A542); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .pos { color: var(--pos); }
  .neg { color: var(--neg); }
  .lux .pos, .hero .pos, .k .pos { color: #30D158; }
  .mu { color: var(--muted); }

  .tb { border-radius: 24px; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .24), 0 18px 40px rgba(184, 134, 44, .07); color: #F4EEDD; overflow-x: auto; padding-bottom: 6px; }
  .tt { display: flex; align-items: baseline; gap: 12px; padding: 16px 20px 8px; flex-wrap: wrap; }
  .tt h2 { margin: 0; font-size: 17px; font-weight: 700; }
  .tt span { font-size: 12px; color: #9A917B; }
  .tt.in { padding: 0 0 12px; }
  .g { display: grid; align-items: center; gap: 8px; padding: 0 20px; min-height: 40px; font-variant-numeric: tabular-nums; font-size: 14px; }
  .g > * { min-width: 0; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g > :first-child { text-align: left; }
  .osv { grid-template-columns: minmax(0, 1.6fr) repeat(3, 150px) 160px 170px; min-height: 48px; }
  .mx { grid-template-columns: minmax(190px, 1.5fr) repeat(var(--n), minmax(86px, 1fr)) minmax(100px, 1fr); min-width: calc(330px + var(--n) * 94px); }
  .pf { grid-template-columns: minmax(0, 1.4fr) repeat(3, 130px) minmax(240px, 1.3fr); min-height: 50px; }
  .th { min-height: 34px; font-size: 11.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9A917B; }
  .rw { border-top: 1px solid rgba(255, 255, 255, .06); }
  .rw:hover { background: rgba(232, 194, 119, .05); }
  .rw button { height: 30px; padding: 0 8px; margin-right: -8px; border-radius: 8px; color: inherit; font: inherit; text-align: right; transition: background .15s, box-shadow .15s; }
  .rw button:not(:disabled):hover { box-shadow: inset 0 0 0 1px rgba(232, 194, 119, .55); color: #F6E3A1; cursor: pointer; }
  .rw button:disabled { color: #5d584c; }
  .rw button.pos:not(:disabled) { color: #7ED08A; }
  .grp { min-height: 36px; margin-top: 6px; font-weight: 700; color: #E8C277; border-top: 1px solid rgba(232, 194, 119, .18); }
  .grp .pos { color: #7ED08A; }
  .sum { font-weight: 600; color: #cfc8b3; border-top: 1px solid rgba(255, 255, 255, .1); }
  .tot { min-height: 46px; margin-top: 4px; font-weight: 700; color: #E8C277; border-top: 1px solid rgba(232, 194, 119, .4); }
  .tot .neg, .rw .neg, .sum .neg { color: #FF8A7E; }
  .nm { display: flex; align-items: center; gap: 9px; }
  .nm em { margin-left: 8px; padding: 1px 8px; border-radius: 99px; font-size: 11px; font-style: normal; color: #E8C277; background: rgba(232, 194, 119, .14); }
  .ex { display: flex; align-items: center; justify-content: flex-end; gap: 10px; }
  .pb { flex: 1; max-width: 240px; height: 7px; border-radius: 99px; background: rgba(255, 255, 255, .08); overflow: hidden; }
  .pb i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #F4DDA6, #D9A93F); }
  .pb i.over { background: linear-gradient(90deg, #E27D6E, #B4574A); }
  .ex small { width: 42px; font-size: 13px; text-align: right; }
  .ex small.neg { color: #FF8A7E; }

  /* окно поуже (ноутбук 13″): таблицы по месяцам компактнее, чтобы влезали без прокрутки */
  @media (max-width: 1279px) {
    .g { gap: 4px; padding: 0 14px; font-size: 12.5px; }
    .mx { grid-template-columns: minmax(124px, 1.3fr) repeat(var(--n), minmax(64px, 1fr)) minmax(76px, 1fr); min-width: calc(220px + var(--n) * 68px); }
    .pf { grid-template-columns: minmax(0, 1fr) repeat(3, 84px) minmax(160px, 1fr); }
    .th i.wide { display: none; }
    .tabs button { padding: 0 13px; }
    .pf .pb { max-width: 90px; }
    .pm { flex-wrap: wrap; }
    .th { font-size: 10.5px; letter-spacing: .02em; }
  }
  /* общие блоки вкладок: два столбца карточек, мост, движение денег, план */
  .dg2 { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 18px; }
  .rel { position: relative; }
  .hm { color: #a99366; }
  .au { position: absolute; right: -40px; top: -60px; width: 220px; height: 220px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .3), rgba(244, 190, 90, 0) 66%); animation: anBr 6s ease-in-out infinite; pointer-events: none; }
  @keyframes anBr { 50% { transform: scale(1.2); opacity: .6; } }
  .hero::before, .hero::after { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none; background: conic-gradient(from var(--a), transparent 0deg, transparent 250deg, rgba(232, 194, 119, .25) 300deg, rgba(255, 236, 170, .95) 345deg, transparent 360deg); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); animation: anOrb 7s linear infinite; }
  .hero::after { display: none; } /* размытая копия рамки перерисовывалась каждый кадр */
  .hero { contain: paint; }
  @keyframes anOrb { to { --a: 360deg; } }
  .wfc, .phc, .flc, .side { padding: 20px 22px; }
  .wfc { padding-bottom: 46px; }
  .wfc .tt, .flc .tt { position: relative; }
  .wfc .tt span { color: #a99366; }
  .side { display: flex; flex-direction: column; gap: 10px; }
  .side h2 { margin: 0; font-size: 17px; font-weight: 600; }
  .st { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 3px; padding: 12px 14px; border-radius: 16px; background: rgba(255, 255, 255, .035); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .14); min-width: 0; }
  .st > * { flex-shrink: 0; }
  .st > span { font-size: 12px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .st > b { font-size: 21px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .st small { font-size: 12px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .st.gl { background: rgba(232, 194, 119, .08); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .4); }
  .st .gtx.neg { background: none; color: #FF8A7E; }
  .kv2 { display: flex; align-items: center; gap: 9px; padding: 5px 0; font-size: 14px; white-space: nowrap; }
  .kv2 + .kv2 { border-top: .5px solid rgba(232, 194, 119, .14); }
  .kv2 i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .kv2 span { flex: 1; color: #cfc8b3; }
  .kv2 b { font-variant-numeric: tabular-nums; }
  .wf { position: relative; display: flex; align-items: flex-end; gap: 26px; height: 230px; margin-top: 34px; padding: 0 8px; }
  .wf > div { flex: 1; height: 100%; position: relative; }
  .wf .b { position: absolute; left: 18%; right: 18%; border-radius: 12px; transform-origin: bottom; animation: anGy .9s cubic-bezier(.2, .9, .3, 1) both; }
  .wf .v { position: absolute; left: -10px; right: -10px; text-align: center; font-weight: 700; font-size: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; animation: anFd .6s ease both; }
  .wf .lb { position: absolute; bottom: -28px; left: 0; right: 0; text-align: center; font-size: 12.5px; color: #9A917B; white-space: nowrap; }
  .wf .cn { position: absolute; left: 82%; width: calc(36% + 26px); height: 0; border-top: 1.5px dashed rgba(232, 194, 119, .4); animation: anFd .6s ease 1s both; }
  @keyframes anGy { from { transform: scaleY(0); } }
  @keyframes anFd { from { opacity: 0; } }
  .osv.grp > :first-child { grid-column: 1 / -1; }
  .gn { display: flex; align-items: center; gap: 10px; color: #F4EEDD; }
  .gn i { width: 10px; height: 10px; border-radius: 3px; flex: none; }
  .gn small { font-weight: 500; color: #9A917B; font-size: 12px; }
  .in2 { width: 30px; height: 30px; border-radius: 50%; flex: none; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; font-style: normal; color: #F0CB82; background: rgba(240, 203, 130, .14); }
  .ell { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nm .ell { flex: 0 1 auto; }
  .dv { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
  .dv .tr { position: relative; width: 72px; height: 6px; flex: none; border-radius: 3px; background: rgba(255, 255, 255, .06); }
  .dv .tr::after { content: ""; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 1px; background: rgba(255, 255, 255, .2); }
  .dv .tr i { position: absolute; top: 0; bottom: 0; border-radius: 3px; animation: anFd .8s ease both; }
  .dv small { min-width: 56px; text-align: right; font-size: 12.5px; }
  .fl2 { position: relative; height: 300px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 18px; margin: 30px 0 46px; }
  .fl2 .m { position: relative; }
  .ax0 { position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid rgba(232, 194, 119, .25); }
  .fl2 .up, .fl2 .dn { position: absolute; left: 22%; right: 22%; animation: anGy .9s cubic-bezier(.2, .9, .3, 1) both; }
  .fl2 .up { bottom: 50%; border-radius: 10px 10px 3px 3px; background: linear-gradient(180deg, #9BE3A6, #3F9A57); transform-origin: bottom; }
  .fl2 .dn { top: 50%; border-radius: 3px 3px 10px 10px; background: linear-gradient(0deg, #E8C277, #8A6212); transform-origin: top; }
  .fl2 .nv { position: absolute; left: -6px; right: -6px; text-align: center; font-size: 12px; font-weight: 700; white-space: nowrap; animation: anFd .6s ease .6s both; }
  .fl2 .nv.ov { color: #E8C277; }
  .fl2 .lbl { position: absolute; bottom: -30px; left: 0; right: 0; text-align: center; font-size: 12.5px; color: #9A917B; white-space: nowrap; }
  .fl2 svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
  .nl { animation: anLn 1.6s cubic-bezier(.3, .8, .2, 1) .8s both; }
  @keyframes anLn { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
  .lg2 { display: flex; gap: 16px; font-size: 12px; color: #cfc8b3; }
  .lg2 i { display: inline-block; width: 10px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
  .flc .tt.in { padding-bottom: 0; }
  .pl2 { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); }
  .cap { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #a99366; white-space: nowrap; overflow: hidden; }
  .dot { position: relative; width: 6px; height: 6px; border-radius: 50%; background: #E8C277; flex: none; }
  .dot::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: #E8C277; animation: anPl 2.2s ease-out infinite; }
  @keyframes anPl { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(3.4); opacity: 0; } }
  .ph { display: flex; align-items: center; gap: 26px; margin: 16px 0 14px; }
  .ring { position: relative; width: 140px; height: 140px; flex: none; }
  .ring svg { transform: rotate(-90deg); }
  .arcp { animation: anArc 1.4s cubic-bezier(.3, .8, .2, 1) .2s both; }
  @keyframes anArc { from { stroke-dasharray: 0 100; } }
  .rcv { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .rcv b { font-size: 28px; font-weight: 700; line-height: 1; }
  .rcv small { font-size: 11px; color: #a99366; margin-top: 4px; }
  .pk { flex: 1; min-width: 0; }
  .pk .kv2 { padding: 8px 0; }
  .pnote { font-size: 13px; color: #7ED08A; }
  .pnote.bad { color: #FF8A7E; }
  .sum4 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto 1fr 1fr; }
  .sum4 .tt { grid-column: 1 / -1; }
  .pb { position: relative; overflow: visible; }
  .pb i { animation: anGx 1s cubic-bezier(.3, .8, .2, 1) .2s both; transform-origin: left; }
  .pb i.fast { background: linear-gradient(90deg, #F6C979, #E0913A); }
  .pb em { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: 1px; background: #FFF6D6; box-shadow: 0 0 6px rgba(255, 246, 214, .7); }
  @keyframes anGx { from { transform: scaleX(0); } }
  @media (max-width: 1279px) {
    .dg2, .pl2 { grid-template-columns: minmax(0, 1fr); }
    .side:not(.sum4) { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .side:not(.sum4) h2 { grid-column: 1 / -1; }
    .osv { grid-template-columns: minmax(0, 1fr) repeat(3, 100px) 84px 116px; }
    .dv .tr { display: none; }
    .wf .v { font-size: 14px; }
  }
  @media (prefers-reduced-motion: reduce) { .au, .hero::before, .hero::after, .dot::after, .wf .b, .wf .v, .wf .cn, .fl2 .up, .fl2 .dn, .fl2 .nv, .nl, .arcp, .pb i, .dv .tr i { animation: none; } }
  .pn { margin: -4px 20px 10px; font-size: 12.5px; color: #a99366; }
</style>
