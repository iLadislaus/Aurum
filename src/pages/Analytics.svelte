<script>
  // Аналитика на компьютере: сводка (обзор и главное из финансового отчёта), счета и остатки, движение денег, траты по категориям и план с фактом.
  // Любая сумма кликабельна: показывает операции, из которых сложилась. Всё выгружается в Excel одним файлом
  import { onMount, untrack } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import Drill from '../desk/Drill.svelte';
  import AnSummary from '../desk/AnSummary.svelte';
  import { loadReportData } from '../lib/analytics.js';
  import { buildReport, periodOf, dayKey, ymOf, FULL, ruDate, daysIn } from '../lib/report.js';
  import { osv, dds, pivot, monthsOf, PIVOT_ROWS, PIVOT_WHAT } from '../lib/books.js';
  import { booksFile, booksName } from '../lib/booksXlsx.js';
  import { giveFile } from '../lib/download.js';
  import { openAnalytics, anGo } from '../lib/analytics.svelte.js';
  import { oc } from '../lib/opcard.svelte.js';
  import { keys } from '../lib/desktop.svelte.js';
  import { fmt } from '../lib/format.js';

  const TABS = [['sum', 'Сводка'], ['osv', 'Счета и остатки'], ['dds', 'Движение денег'], ['pivot', 'По категориям'], ['plan', 'План и факт']];
  const KINDS = [['m', 'Месяц'], ['q', 'Квартал'], ['y', 'Год'], ['r', 'Свой']];
  const COL = ['#F2D27F', '#D9A542', '#B8862C', '#8F6A22', '#E9A07A', '#7FC29B', '#6E6A5E'];
  const today = dayKey(new Date());
  const nowYm = ymOf(today);

  let raw = $state.raw(null), err = $state('');
  let tab = $state('sum'), kind = $state('m');
  let pick = $state({ m: nowYm, q: Math.floor(nowYm / 12) * 4 + Math.floor((nowYm % 12) / 3), y: Math.floor(nowYm / 12) });
  let from = $state(today.slice(0, 8) + '01'), to = $state(today);
  let avg = $state(true); // план-факт за несколько месяцев: суммы или в среднем за месяц
  let what = $state('exp'), by = $state('cat'), heat = $state(true);
  let drill = $state(null), xl = $state('');

  async function load() {
    err = '';
    try { raw = await loadReportData(); } catch (e) { if (!raw) err = e.message || 'Не удалось загрузить'; }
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
    if (kind === 'q') for (let v = q(nowYm); v >= q(firstYm); v--) l.push([v, `${(v % 4) + 1} квартал ${Math.floor(v / 4)}`]);
    if (kind === 'y') for (let v = Math.floor(nowYm / 12); v >= Math.floor(firstYm / 12); v--) l.push([v, `${v} год`]);
    return l;
  });
  const period = $derived(periodOf(kind, pick[kind], from || today, to || today));
  const months = $derived(monthsOf(period));
  const O = $derived(raw ? osv(raw, period, today) : null);
  const D = $derived(raw ? dds(raw, months, today) : null);
  const P = $derived(raw ? pivot(raw, months, what, by, 14) : null);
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
  const pivotOps = (e) => e.ops.flat();
  // сколько периода прошло (для риски «сегодня»), только если период идёт сейчас
  const pace = $derived(today >= period.from && today <= period.to ? Math.round((daysIn(period.from, today) / daysIn(period.from, period.to)) * 100) : null);
  const daysLeft = $derived(today >= period.from && today <= period.to ? daysIn(today, period.to) : 0);
  const span = $derived(months.length > 1 ? `${months[0].label} – ${months.at(-1).label}` : months[0]?.label ?? period.label);
  const step = (d) => { const i = choices.findIndex((c) => c[0] === pick[kind]); const n = choices[i - d]; if (n) pick[kind] = n[0]; };

  const money = (v, d = 0) => (v < 0 ? '−' : '') + fmt(Math.abs(v), d);
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 0);
  const cur = (c) => ({ UAH: '₴', USD: '$', EUR: '€' })[c] ?? c;
  const open = (title, ops, signedList = false) => { if (ops?.length) drill = { title, ops, signed: signedList }; };

  // тепловая карта: чем больше сумма в ячейке, тем ярче золото
  const heatBg = (v) => (heat && P?.max > 0 && v > 0 ? `rgba(226, 178, 80, ${(0.07 + 0.5 * (v / P.max)).toFixed(3)})` : 'transparent');
  // структура по месяцам для графика сводной: каждая колонка = 100% месяца
  const stack = $derived.by(() => {
    if (!P) return [];
    const lead = P.rows.filter((r) => !r.rest).slice(0, 6);
    return months.map((m, i) => {
      const tot = P.totals[i];
      const segs = lead.map((r, k) => ({ name: r.name, v: r.values[i], c: COL[k] }));
      const rest = tot - segs.reduce((s, x) => s + x.v, 0);
      if (rest > 0.5) segs.push({ name: 'Остальное', v: rest, c: COL[6] });
      return { label: m.label, tot, segs: segs.filter((x) => x.v > 0).map((x) => ({ ...x, p: tot > 0 ? (x.v / tot) * 100 : 0 })) };
    });
  });
  const legend = $derived(P ? [...P.rows.filter((r) => !r.rest).slice(0, 6).map((r, k) => ({ name: r.name, c: COL[k] })), ...(P.rows.length > 6 ? [{ name: 'Остальное', c: COL[6] }] : [])] : []);
  // счета и остатки: мост «было → пришло → ушло → стало» и переводы между своими счетами
  const GC = { card: '#E8C277', env: '#B8862C', debt: '#FF8A7E', fx: '#7ED08A' };
  const wf = $derived.by(() => {
    if (!O) return { bars: [], tr: 0 };
    const home = O.groups.filter((g) => g.key !== 'fx').flatMap((g) => g.list);
    const ids = new Set(home.map((x) => x.id));
    const tr = home.flatMap((x) => x.ops).filter((o) => o.action === 'TRANSFER' && o.part > 0 && ids.has(o.from_account_id)).reduce((t, o) => t + o.part, 0);
    const { start: S, inc: I, out: X, end: E } = O.total;
    const lo = Math.min(0, S, E, S + I - X), hi = Math.max(S + I, S, E, 1);
    const sc = (hi - lo) * 1.1, p = (v) => ((v - lo) / sc) * 100;
    const fb = (v) => fmt(Math.round(v), 0);
    return { tr, bars: [
      { n: `Было ${ruDate(O.from).slice(0, 5)}`, b: p(Math.min(0, S)), h: (Math.abs(S) / sc) * 100, top: p(Math.max(0, S)), v: `${money(S)} ₴`, bg: 'linear-gradient(180deg,rgba(232,194,119,.6),rgba(140,100,30,.35))', sh: 'none', c: '#F4EEDD', cl: p(S) },
      { n: 'Пришло', b: p(S), h: (I / sc) * 100, top: p(S + I), v: '+' + fb(I), bg: 'linear-gradient(180deg,#9BE3A6,#3F9A57)', sh: '0 0 18px rgba(126,208,138,.35)', c: '#7ED08A', cl: p(S + I) },
      { n: 'Ушло', b: p(S + I - X), h: (X / sc) * 100, top: p(S + I), v: '−' + fb(X), bg: 'linear-gradient(180deg,#FF9F93,#B4574A)', sh: '0 0 18px rgba(255,138,126,.3)', c: '#FF8A7E', cl: p(E) },
      { n: `Стало ${ruDate(O.to).slice(0, 5)}`, b: p(Math.min(0, E)), h: (Math.abs(E) / sc) * 100, top: p(Math.max(0, E)), v: `${money(E)} ₴`, bg: 'linear-gradient(180deg,#FFF6D6,#D9A93F)', sh: '0 0 24px rgba(232,194,119,.45)', c: '#F6E3A1', cl: 0 }] };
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
      const bytes = booksFile({ period, osv: O, dds: D, pivot: pivot(raw, months, what, by), plan: buildReport(raw, period).plan, whatName: PIVOT_WHAT.find((x) => x[0] === what)[1], byName: PIVOT_ROWS.find((x) => x[0] === by)[1] });
      await giveFile(bytes, booksName(period), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      xl = 'done';
    } catch { xl = 'fail'; }
    setTimeout(() => (xl = ''), 2400);
  }
</script>

<section>
  <div class="head rise">
    <div class="tl"><div class="sub">{period.label}</div><h1 class="large-title">Аналитика</h1></div>
    <div class="per">
      <div class="kinds">{#each KINDS as [k, t] (k)}<button class:on={kind === k} onclick={() => (kind = k)}>{t}</button>{/each}</div>
      {#if kind === 'r'}
        <div class="rg"><input type="date" bind:value={from} max={today} aria-label="С даты" /><span>—</span><input type="date" bind:value={to} max={today} aria-label="По дату" /></div>
      {:else}
      <button class="ar" aria-label="Раньше" disabled={choices.findIndex((c) => c[0] === pick[kind]) >= choices.length - 1} onclick={() => step(-1)}><Icon name="chevron" size={16} /></button>
      <select value={pick[kind]} onchange={(e) => (pick[kind] = Number(e.currentTarget.value))} aria-label="Период">
        {#each choices as [v, t] (v)}<option value={v}>{t}</option>{/each}
      </select>
      <button class="ar nx" aria-label="Позже" disabled={choices.findIndex((c) => c[0] === pick[kind]) <= 0} onclick={() => step(1)}><Icon name="chevron" size={16} /></button>
      {/if}
    </div>
    <div class="db">
      <button class="btn" onclick={() => openAnalytics(kind === 'm' ? pick.m : nowYm)}><Icon name="chart" size={16} />Подробный отчёт</button>
      <button class="btn gold" disabled={!raw} onclick={excel}>{xl === 'busy' ? 'Собираю…' : xl === 'done' ? 'Готово' : xl === 'fail' ? 'Не получилось' : 'Экспорт в Excel'}</button>
    </div>
  </div>

  <div class="tabs rise" role="tablist">
    {#each TABS as [k, t] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{t}</button>{/each}
  </div>

  {#if err}
    <p class="msg">{err}</p>
  {:else if !raw}
    <p class="msg">Считаю…</p>
  {:else if tab === 'sum'}
    {#key period.from + period.to}<AnSummary r={R} {open} />{/key}
  {:else if tab === 'osv'}
    <div class="dg2">
      <div class="hero wfc rise">
        <i class="au"></i>
        <div class="tt in rel"><h2>Сколько было и сколько стало</h2><span class="hm">{ruDate(O.from)} — {ruDate(O.to)} · счета в гривне</span></div>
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
        <h2>За период</h2>
        <div class="st"><span>Изменение</span><b class:pos={O.total.end - O.total.start > 0} class:neg={O.total.end - O.total.start < 0}>{signed(O.total.end - O.total.start)} ₴</b>{#if O.total.start > 0}<small>{signed(Math.round(((O.total.end - O.total.start) / O.total.start) * 100))}% к остатку на {ruDate(O.from)}</small>{/if}</div>
        <div class="st"><span title="Без переводов между своими счетами">Без переводов между счетами</span><div class="kv2"><span>Пришло</span><b class="pos">+{fmt(Math.max(0, O.total.inc - wf.tr), 0)} ₴</b></div><div class="kv2"><span>Ушло</span><b>−{fmt(Math.max(0, O.total.out - wf.tr), 0)} ₴</b></div></div>
        <div class="st"><span title="Переводы между своими счетами">Переводы между счетами</span><b>{fmt(wf.tr, 0)} ₴</b><small>на итог не влияют</small></div>
      </div>
    </div>
    <div class="tb rise">
      <div class="g osv th"><span>Счёт</span><span>На {ruDate(O.from)}</span><span>Пришло</span><span>Ушло</span><span>Изменение</span><span>На {ruDate(O.to)}</span></div>
      {#each O.groups as g, gi (g.key)}
        <div class="g osv grp"><span class="gn"><i style:background={GC[g.key]}></i>{g.name}<small>· {g.list.length}</small></span></div>
        {#each g.list as x (x.id)}
          {@const d = x.end - x.start}
          <div class="g osv rw">
            <span class="nm"><i class="in2" style:color={GC[g.key]}>{x.name.slice(0, 1).toUpperCase()}</i><span class="ell">{x.name}</span></span>
            <span class="mu">{money(x.start, 2)} {cur(x.currency)}</span>
            <button class="pos" disabled={!x.inc} onclick={() => open(`${x.name}: пришло`, x.ops.filter((o) => o.part > 0), true)}>{x.inc ? '+' + fmt(x.inc, 2) : '–'}</button>
            <button disabled={!x.out} onclick={() => open(`${x.name}: ушло`, x.ops.filter((o) => o.part < 0), true)}>{x.out ? '−' + fmt(x.out, 2) : '–'}</button>
            <span class="dv"><span class="tr"><i style:left="{d >= 0 ? 50 : 50 - dw(d)}%" style:width="{dw(d)}%" style:background={d > 0 ? '#7ED08A' : d < 0 ? '#FF8A7E' : '#5A5444'}></i></span><small class:pos={d > 0} class:neg={d < 0}>{Math.abs(d) < 0.005 ? '0' : signed(d)}</small></span>
            <b>{money(x.end, 2)} {cur(x.currency)}</b>
          </div>
        {/each}
        {#if g.total && g.list.length > 1}
          {@const gd = g.total.end - g.total.start}
          <div class="g osv sum"><span>Итого: {g.name.toLowerCase()}</span><span>{money(g.total.start, 2)}</span><span class="pos">{g.total.inc ? '+' + fmt(g.total.inc, 2) : '–'}</span><span>{g.total.out ? '−' + fmt(g.total.out, 2) : '–'}</span><span class:pos={gd > 0} class:neg={gd < 0}>{signed(gd)}</span><b>{money(g.total.end, 2)} ₴</b></div>
        {/if}
      {/each}
      <div class="g osv tot"><span>Итого в гривне</span><span>{money(O.total.start, 2)}</span><span>+{fmt(O.total.inc, 2)}</span><span>−{fmt(O.total.out, 2)}</span><span>{signed(O.total.end - O.total.start)}</span><b>{money(O.total.end, 2)} ₴</b></div>
    </div>
    <p class="note">Переводы между своими счетами дают одинаковый «пришло» и «ушло»: на итог они не влияют. Валютные счета — в своей валюте, в итог не входят. Клик по сумме покажет операции.</p>
  {:else if tab === 'dds'}
    <div class="dg2">
      <div class="lux flc rise">
        <div class="tt in"><h2>Пришло и ушло по месяцам</h2><span>линия — чистый поток</span></div>
        <div class="fl2" style:--n={months.length}>
          <div class="ax0"></div>
          {#each fl.cols as c, i (c.label)}
            <div class="m">
              <span class="up" style:height="{c.u}%" style:animation-delay="{i * 80}ms" title="Пришло: {fmt(c.inc, 0)} ₴"></span>
              <span class="dn" style:height="{c.d}%" style:animation-delay="{i * 80}ms" title="Ушло: {fmt(c.out, 0)} ₴"></span>
              <span class="nv pos" style:bottom="calc(50% + {c.u}% + 6px)">+{c.iv}</span>
              <span class="nv ov" style:top="calc(50% + {c.d}% + 6px)">−{c.ov}</span>
              <span class="lbl">{c.label}</span>
            </div>
          {/each}
          {#if fl.cols.length > 1}<svg class="nl" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={fl.pts} fill="none" stroke="#FFF6D6" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" /></svg>{/if}
        </div>
        <div class="lg2"><span><i style:background="#7ED08A"></i>Пришло</span><span><i style:background="#E8C277"></i>Ушло</span>{#if fl.cols.length > 1}<span><i style:background="#FFF6D6"></i>Чистый поток</span>{/if}</div>
      </div>
      <div class="lux side rise">
        <h2>{span}</h2>
        <div class="st f"><span>Пришло</span><b class="pos">+{fmt(D.inflow.total, 0)} ₴</b><small>в среднем {fmt(D.inflow.total / months.length, 0)} ₴ в месяц</small></div>
        <div class="st f"><span>Ушло</span><b>−{fmt(D.outflow.total, 0)} ₴</b><small>в среднем {fmt(D.outflow.total / months.length, 0)} ₴ в месяц</small></div>
        <div class="st f gl"><span>Чистый поток</span><b class="gtx" class:neg={D.netTotal < 0}>{signed(D.netTotal)} ₴</b><small>{fl.best ? `лучший — ${fl.best.label}, ${signed(fl.best.v)} ₴` : `было ${money(D.opening[0])} ₴, стало ${money(D.closing.at(-1))} ₴`}</small></div>
      </div>
    </div>
    <div class="tb">
      <div class="tt"><h2>Движение денег по месяцам</h2><span>строки — категории; клик по сумме покажет операции</span></div>
      <div class="g mx th" style:--n={months.length}><span>Статья</span>{#each months as m (m.ym)}<span>{m.label}</span>{/each}<span>Итого</span></div>
      <div class="g mx sum" style:--n={months.length}><span>Остаток на начало</span>{#each D.opening as v, i (i)}<span>{money(v)}</span>{/each}<span>{money(D.opening[0])}</span></div>
      <div class="g mx grp" style:--n={months.length}><span>Пришло</span>{#each D.inflow.values as v, i (i)}<span class="pos">{v ? '+' + fmt(v, 0) : '–'}</span>{/each}<b class="pos">+{fmt(D.inflow.total, 0)}</b></div>
      {#each D.inflow.list as e (e.id)}
        <div class="g mx rw" style:--n={months.length}><span class="nm">{e.name}</span>{#each e.values as v, i (i)}<button disabled={!v} onclick={() => open(`${e.name} · ${months[i].label}`, e.ops[i])}>{v ? fmt(v, 0) : '–'}</button>{/each}<b>{fmt(e.total, 0)}</b></div>
      {/each}
      <div class="g mx grp" style:--n={months.length}><span>Ушло</span>{#each D.outflow.values as v, i (i)}<span>{v ? '−' + fmt(v, 0) : '–'}</span>{/each}<b>−{fmt(D.outflow.total, 0)}</b></div>
      {#each D.outflow.list as e (e.id)}
        <div class="g mx rw" style:--n={months.length}><span class="nm">{e.name}</span>{#each e.values as v, i (i)}<button disabled={!v} onclick={() => open(`${e.name} · ${months[i].label}`, e.ops[i])}>{v ? fmt(v, 0) : '–'}</button>{/each}<b>{fmt(e.total, 0)}</b></div>
      {/each}
      <div class="g mx tot" style:--n={months.length}><span>Чистый поток</span>{#each D.net as v, i (i)}<span class:neg={v < 0}>{signed(v)}</span>{/each}<b class:neg={D.netTotal < 0}>{signed(D.netTotal)}</b></div>
      <div class="g mx sum" style:--n={months.length}><span>Остаток на конец</span>{#each D.closing as v, i (i)}<span>{money(v)}</span>{/each}<b>{money(D.closing.at(-1))}</b></div>
    </div>
  {:else if tab === 'pivot'}
    <div class="cfg lux">
      <label><span>Что считаем</span><div class="kinds">{#each PIVOT_WHAT as [k, t] (k)}<button class:on={what === k} onclick={() => (what = k)}>{t}</button>{/each}</div></label>
      <label><span>Строки</span><div class="kinds">{#each PIVOT_ROWS as [k, t] (k)}<button class:on={by === k} onclick={() => (by = k)}>{t}</button>{/each}</div></label>
      <label class="ck"><input type="checkbox" bind:checked={heat} /> Тепловая карта</label>
    </div>
    <div class="tb">
      <div class="tt"><h2>{PIVOT_WHAT.find((x) => x[0] === what)[1]}: {PIVOT_ROWS.find((x) => x[0] === by)[1].toLowerCase()} × месяц, ₴</h2><span>клик по сумме или строке покажет операции, а в них можно править</span></div>
      <div class="g pv th" style:--n={months.length}><span>{PIVOT_ROWS.find((x) => x[0] === by)[1]}</span>{#each months as m (m.ym)}<span>{m.label}</span>{/each}<span>Итого</span><span>Доля</span></div>
      {#each P.rows as e (e.key)}
        <div class="g pv rw" style:--n={months.length}>
          <button class="nm" title="Все операции: {e.name}" onclick={() => open(`${e.name} · ${span}`, pivotOps(e))}><i class="ic"><Icon name={e.icon} size={14} /></i>{e.name}</button>
          {#each e.values as v, i (i)}<button class="cell" style:background={heatBg(v)} disabled={!v} onclick={() => open(`${e.name} · ${months[i].label}`, e.ops[i])}>{v ? fmt(v, 0) : '–'}</button>{/each}
          <button class="tl" disabled={!e.total} onclick={() => open(`${e.name} · ${span}`, pivotOps(e))}>{fmt(e.total, 0)}</button><span class="mu">{e.share}%</span>
        </div>
      {:else}
        <p class="msg">За эти месяцы {what === 'exp' ? 'расходов' : 'доходов'} нет</p>
      {/each}
      <div class="g pv tot" style:--n={months.length}><span>Итого</span>{#each P.totals as v, i (i)}<button disabled={!v} onclick={() => open(`${PIVOT_WHAT.find((x) => x[0] === what)[1]} · ${months[i].label}`, P.rows.flatMap((e) => e.ops[i]))}>{fmt(v, 0)}</button>{/each}<b>{fmt(P.grand, 0)}</b><span>100%</span></div>
    </div>
    {#if P.rows.length}
      <div class="card lux">
        <div class="tt in"><h2>Структура по месяцам</h2><span>каждый столбец = 100% месяца</span></div>
        <div class="stk" style:--n={months.length}>
          {#each stack as m (m.label)}
            <div class="sc"><div class="st">{#each m.segs as s (s.name)}<i style:height="{s.p}%" style:background={s.c} title="{s.name}: {fmt(s.v, 0)} ₴"></i>{/each}</div><span>{m.label}</span><small>{fmt(m.tot, 0)}</small></div>
          {/each}
        </div>
        <div class="lg">{#each legend as l (l.name)}<span><i style:background={l.c}></i>{l.name}</span>{/each}</div>
      </div>
    {/if}
  {:else if tab === 'plan'}
    {#if !plan?.rows.length}
      <p class="msg">За {period.label.toLowerCase()} нет ни плана, ни расходов</p>
    {:else}
      {#if many}
        <div class="pm"><span>{plan.span} мес. в периоде · показывать</span><div class="kinds"><button class:on={avg} onclick={() => (avg = true)}>В среднем за месяц</button><button class:on={!avg} onclick={() => (avg = false)}>Сумма за период</button></div></div>
      {/if}
      {@const sp = pv.total ? Math.round((pv.fact / pv.total) * 100) : 0}
      <div class="dg2 pl2">
        <div class="hero phc rise">
          <i class="au"></i>
          <div class="cap rel"><span class="dot"></span>{pv.on ? 'Средний месяц' : 'План'} · {period.label.toLowerCase()}{#if pace != null} · прошло {pace}% периода{/if}</div>
          <div class="ph rel">
            <div class="ring">
              <svg viewBox="0 0 120 120" width="140" height="140" aria-hidden="true">
                <defs><linearGradient id="an-pg" x1="0" x2="1"><stop offset="0" stop-color="#FFF6D6" /><stop offset="1" stop-color="#D9A93F" /></linearGradient></defs>
                <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(232,194,119,.14)" stroke-width="11" />
                <circle class="arcp" cx="60" cy="60" r="50" fill="none" pathLength="100" stroke={sp > 100 ? '#FF8A7E' : 'url(#an-pg)'} stroke-width="11" stroke-linecap="round" stroke-dasharray="{Math.max(0.5, Math.min(100, sp))} 100" />
                {#if pace != null}<line x1="103" y1="60" x2="117" y2="60" stroke="#FFF6D6" stroke-width="2" stroke-linecap="round" transform="rotate({pace * 3.6} 60 60)" />{/if}
              </svg>
              <div class="rcv"><b class:gtx={sp <= 100} class:neg={sp > 100}>{sp}%</b><small>потрачено</small></div>
            </div>
            <div class="pk">
              <div class="kv2"><i style:background="#E8C277"></i><span>Потрачено</span><b>{fmt(pv.fact, 0)} ₴</b></div>
              <div class="kv2"><i style:background="#6E6A5E"></i><span>План</span><b>{fmt(pv.total, 0)} ₴</b></div>
              {#if pace != null}<div class="kv2"><i style:background="#FFF6D6"></i><span>Прошло времени</span><b>{pace}%</b></div>{/if}
            </div>
          </div>
          <div class="pnote rel" class:bad={pace != null ? sp > pace + 5 : sp > 100}>{pace != null ? (sp > pace + 5 ? `Быстрее плана: прошло ${pace}% периода, потрачено ${sp}%` : `В темпе: прошло ${pace}% периода, потрачено ${sp}%`) : sp > 100 ? `План превышен на ${fmt(pv.fact - pv.total, 0)} ₴` : `План выполнен: потрачено ${sp}%`}</div>
        </div>
        <div class="lux side sum4 rise">
          <div class="tt in"><h2>Итоги по плану</h2><span>клик по факту — операции</span></div>
          <div class="st"><span>Осталось по плану</span><b>{fmt(Math.max(0, pv.total - pv.fact), 0)} ₴</b><small>{pace != null && plan.span === 1 && daysLeft > 0 ? `это ${fmt(Math.max(0, pv.total - pv.fact) / daysLeft, 0)} ₴ в день` : 'не потрачено из плана'}</small></div>
          <div class="st"><span>Сэкономлено{pv.on ? ' в мес.' : ''}</span><b class="pos">{fmt(pv.saved, 0)} ₴</b><small>{pv.rows.filter((x) => x.plan && x.left > 0).length} кат. ниже плана</small></div>
          <div class="st"><span>Перерасход{pv.on ? ' в мес.' : ''}</span><b class:neg={pv.over > 0}>{fmt(pv.over, 0)} ₴</b><small class="ell">{pv.rows.filter((x) => x.plan && x.left < 0).map((x) => x.name).slice(0, 3).join(', ') || 'нет'}</small></div>
          <div class="st"><span>Вне плана{pv.on ? ' в мес.' : ''}</span><b style:color="#F6C979">{fmt(pv.off, 0)} ₴</b><small class="ell">{pv.rows.filter((x) => !x.plan).map((x) => x.name).slice(0, 3).join(', ') || 'нет'}</small></div>
        </div>
      </div>
      <div class="tb">
        <div class="tt"><h2>План и факт по категориям</h2><span>{period.label}</span></div>
        {#if pv.on}<p class="pn">Средний месяц: план делится на месяцы, где он задан, а факт — все траты категории за {act} мес. с данными.</p>
        {:else if plan.planMonths && plan.planMonths < plan.span}<p class="pn">План задан на {plan.planMonths} из {plan.span} мес. Факт сравнивается только с этими месяцами, а траты месяцев без плана показаны как «вне плана».</p>{/if}
        <div class="g pf th"><span>Категория</span><span>{pv.on ? 'План в мес.' : 'План'}</span><span>{pv.on ? 'Факт в мес.' : 'Факт'}</span><span>Осталось</span><span>Исполнение{#if pace != null}<i class="wide"> · риска — сегодня</i>{/if}</span></div>
        {#each pv.rows as x (x.id)}
          {@const cat = R.cats.find((c) => c.id === x.id)}
          <div class="g pf rw">
            <span class="nm"><i class="in2">{x.name.slice(0, 1).toUpperCase()}</i><span class="ell">{x.name}</span>{#if !x.plan}<em>вне плана</em>{:else if x.extra}<em title="траты в месяцах, где план не задан">+{fmt(x.extra, 0)} вне плана</em>{/if}</span>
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

<Drill bind:drill />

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
  .cfg .kinds button.on { color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); }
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
  .pv { grid-template-columns: minmax(200px, 1.6fr) repeat(var(--n), minmax(84px, 1fr)) minmax(100px, 1fr) 60px; min-width: calc(400px + var(--n) * 92px); }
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
  .ic { width: 24px; height: 24px; flex: none; border-radius: 8px; display: grid; place-items: center; color: #F0CB82; background: rgba(240, 203, 130, .14); }
  .cell { width: 100%; margin-right: 0 !important; }
  .rw button.nm { width: 100%; margin: 0 0 0 -8px; text-align: left; }
  .rw button.nm span, .rw button.nm { overflow: hidden; text-overflow: ellipsis; }
  .rw button.tl { font-weight: 700; }
  .tot button { height: 32px; padding: 0 8px; margin-right: -8px; border-radius: 8px; color: inherit; font: inherit; text-align: right; transition: box-shadow .15s; }
  .tot button:not(:disabled):hover { box-shadow: inset 0 0 0 1px rgba(232, 194, 119, .55); color: #F6E3A1; cursor: pointer; }
  .ex { display: flex; align-items: center; justify-content: flex-end; gap: 10px; }
  .pb { flex: 1; max-width: 240px; height: 7px; border-radius: 99px; background: rgba(255, 255, 255, .08); overflow: hidden; }
  .pb i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #F4DDA6, #D9A93F); }
  .pb i.over { background: linear-gradient(90deg, #E27D6E, #B4574A); }
  .ex small { width: 42px; font-size: 13px; text-align: right; }
  .ex small.neg { color: #FF8A7E; }

  .card { padding: 16px 20px; }
  .cfg { display: flex; align-items: flex-end; gap: 22px; flex-wrap: wrap; padding: 14px 20px; }
  .cfg label { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #9A917B; }
  .cfg .kinds { background: rgba(118, 118, 128, .24); }
  .cfg .kinds button { color: #cfc8b3; }
  .cfg .kinds button.on { color: #1a150d; }
  .cfg .ck { flex-direction: row; align-items: center; gap: 8px; height: 40px; font-size: 14px; color: #F4EEDD; margin-left: auto; }
  .cfg .ck input { width: 17px; height: 17px; accent-color: #D9B24C; }
  .stk { height: 210px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 22px; }
  .sc { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
  .st { flex: 1; width: 100%; display: flex; flex-direction: column-reverse; gap: 2px; border-radius: 10px; overflow: hidden; background: rgba(255, 255, 255, .04); }
  .st i { display: block; width: 100%; }
  .sc span { font-size: 12px; color: #9A917B; }
  .sc small { font-size: 11.5px; color: #cfc8b3; font-variant-numeric: tabular-nums; }
  .lg { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 14px; font-size: 12.5px; color: #cfc8b3; }
  .lg span { display: flex; align-items: center; gap: 6px; }
  .lg i { width: 9px; height: 9px; border-radius: 3px; }
  /* окно поуже (ноутбук 13″): таблицы по месяцам компактнее, чтобы влезали без прокрутки */
  @media (max-width: 1279px) {
    .g { gap: 4px; padding: 0 14px; font-size: 12.5px; }
    .mx { grid-template-columns: minmax(124px, 1.3fr) repeat(var(--n), minmax(64px, 1fr)) minmax(76px, 1fr); min-width: calc(220px + var(--n) * 68px); }
    .pv { grid-template-columns: minmax(130px, 1.4fr) repeat(var(--n), minmax(64px, 1fr)) minmax(76px, 1fr) 44px; min-width: calc(270px + var(--n) * 68px); }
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
  .hero::after { filter: blur(5px); opacity: .55; }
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
