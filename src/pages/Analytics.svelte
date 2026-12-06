<script>
  // Аналитика на компьютере: учётные отчёты как в 1С — ОСВ по счетам, ДДС, сводная таблица и план-факт.
  // Любая сумма кликабельна: показывает операции, из которых сложилась. Всё выгружается в Excel одним файлом
  import { onMount, untrack } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import Drill from '../desk/Drill.svelte';
  import { loadReportData } from '../lib/analytics.js';
  import { buildReport, periodOf, dayKey, ymOf, FULL, ruDate } from '../lib/report.js';
  import { osv, dds, pivot, monthsOf, PIVOT_ROWS, PIVOT_WHAT } from '../lib/books.js';
  import { booksFile, booksName } from '../lib/booksXlsx.js';
  import { giveFile } from '../lib/download.js';
  import { openAnalytics, anGo } from '../lib/analytics.svelte.js';
  import { oc } from '../lib/opcard.svelte.js';
  import { keys } from '../lib/desktop.svelte.js';
  import { fmt } from '../lib/format.js';

  const TABS = [['osv', 'ОСВ'], ['dds', 'ДДС'], ['pivot', 'Сводная'], ['plan', 'План-факт']];
  const KINDS = [['m', 'Месяц'], ['q', 'Квартал'], ['y', 'Год'], ['r', 'Свой']];
  const COL = ['#F2D27F', '#D9A542', '#B8862C', '#8F6A22', '#E9A07A', '#7FC29B', '#6E6A5E'];
  const today = dayKey(new Date());
  const nowYm = ymOf(today);

  let raw = $state.raw(null), err = $state('');
  let tab = $state('osv'), kind = $state('m');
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
  const R = $derived(raw && tab === 'plan' ? buildReport(raw, period) : null);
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
  const netMax = $derived(D ? Math.max(1, ...D.net.map(Math.abs)) : 1);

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
    <div><div class="sub">Учёт как в 1С · {period.label}</div><h1 class="large-title">Аналитика</h1></div>
    <div class="db">
      <button class="btn" onclick={() => openAnalytics(kind === 'm' ? pick.m : nowYm)}><Icon name="chart" size={16} />Финансовый отчёт</button>
      <button class="btn gold" disabled={!raw} onclick={excel}>{xl === 'busy' ? 'Собираю…' : xl === 'done' ? 'Готово' : xl === 'fail' ? 'Не получилось' : 'Экспорт в Excel'}</button>
    </div>
  </div>

  <div class="bar">
    <div class="tabs" role="tablist">
      {#each TABS as [k, t] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{t}</button>{/each}
    </div>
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
  </div>

  {#if err}
    <p class="msg">{err}</p>
  {:else if !raw}
    <p class="msg">Считаю…</p>
  {:else if tab === 'osv'}
    <div class="kpi">
      <div class="k lux"><span>Остаток на начало</span><b>{money(O.total.start)} ₴</b><small>на {ruDate(O.from)}</small></div>
      <div class="k lux"><span>Приход</span><b class="pos">+{fmt(O.total.inc, 0)} ₴</b><small>включая переводы</small></div>
      <div class="k lux"><span>Расход</span><b>−{fmt(O.total.out, 0)} ₴</b><small>включая переводы</small></div>
      <div class="k hero"><span>Остаток на конец</span><b class="gtx">{money(O.total.end)} ₴</b><small>на {ruDate(O.to)}</small></div>
    </div>
    <div class="tb">
      <div class="tt"><h2>Оборотно-сальдовая ведомость по счетам</h2><span>остаток на начало + приход − расход = остаток на конец</span></div>
      <div class="g osv th"><span>Счёт</span><span>На {ruDate(O.from)}</span><span>Приход</span><span>Расход</span><span>На {ruDate(O.to)}</span></div>
      {#each O.groups as g (g.key)}
        <div class="g osv grp"><span>{g.name}</span></div>
        {#each g.list as x (x.id)}
          <div class="g osv rw">
            <span class="nm">{x.name}</span>
            <span class="mu">{money(x.start, 2)} {cur(x.currency)}</span>
            <button class="pos" disabled={!x.inc} onclick={() => open(`${x.name}: приход`, x.ops.filter((o) => o.part > 0), true)}>{x.inc ? '+' + fmt(x.inc, 2) : '–'}</button>
            <button disabled={!x.out} onclick={() => open(`${x.name}: расход`, x.ops.filter((o) => o.part < 0), true)}>{x.out ? '−' + fmt(x.out, 2) : '–'}</button>
            <b>{money(x.end, 2)} {cur(x.currency)}</b>
          </div>
        {/each}
        {#if g.total && g.list.length > 1}
          <div class="g osv sum"><span>Итого: {g.name.toLowerCase()}</span><span>{money(g.total.start, 2)}</span><span class="pos">+{fmt(g.total.inc, 2)}</span><span>−{fmt(g.total.out, 2)}</span><b>{money(g.total.end, 2)} ₴</b></div>
        {/if}
      {/each}
      <div class="g osv tot"><span>Итого в гривне</span><span>{money(O.total.start, 2)}</span><span>+{fmt(O.total.inc, 2)}</span><span>−{fmt(O.total.out, 2)}</span><b>{money(O.total.end, 2)} ₴</b></div>
    </div>
    <p class="note">Переводы между своими счетами дают одинаковый приход и расход: на итог они не влияют. Валютные счета — в своей валюте, в итог не входят.</p>
  {:else if tab === 'dds'}
    <div class="duo">
      <div class="card lux">
        <div class="tt in"><h2>Чистый денежный поток</h2><span>поступления − выплаты</span></div>
        <div class="bars" style:--n={months.length}>
          {#each months as m, i (m.ym)}
            <div class="bc">
              <b class:neg={D.net[i] < 0}>{signed(D.net[i])}</b>
              <div class="col"><i class:neg={D.net[i] < 0} style:height="{Math.max(3, (Math.abs(D.net[i]) / netMax) * 100)}%"></i></div>
              <span>{m.label}</span>
            </div>
          {/each}
        </div>
      </div>
      <div class="kpi v">
        <div class="k lux"><span>Поступления</span><b class="pos">+{fmt(D.inflow.total, 0)} ₴</b></div>
        <div class="k lux"><span>Выплаты</span><b>−{fmt(D.outflow.total, 0)} ₴</b></div>
        <div class="k hero"><span>Остаток на конец</span><b class="gtx">{money(D.closing.at(-1))} ₴</b><small>было {money(D.opening[0])} ₴</small></div>
      </div>
    </div>
    <div class="tb">
      <div class="tt"><h2>Движение денежных средств по месяцам</h2><span>статьи — категории; клик по сумме покажет операции</span></div>
      <div class="g mx th" style:--n={months.length}><span>Статья</span>{#each months as m (m.ym)}<span>{m.label}</span>{/each}<span>Итого</span></div>
      <div class="g mx sum" style:--n={months.length}><span>Остаток на начало</span>{#each D.opening as v, i (i)}<span>{money(v)}</span>{/each}<span>{money(D.opening[0])}</span></div>
      <div class="g mx grp" style:--n={months.length}><span>Поступления</span>{#each D.inflow.values as v, i (i)}<span class="pos">{v ? '+' + fmt(v, 0) : '–'}</span>{/each}<b class="pos">+{fmt(D.inflow.total, 0)}</b></div>
      {#each D.inflow.list as e (e.id)}
        <div class="g mx rw" style:--n={months.length}><span class="nm">{e.name}</span>{#each e.values as v, i (i)}<button disabled={!v} onclick={() => open(`${e.name} · ${months[i].label}`, e.ops[i])}>{v ? fmt(v, 0) : '–'}</button>{/each}<b>{fmt(e.total, 0)}</b></div>
      {/each}
      <div class="g mx grp" style:--n={months.length}><span>Выплаты</span>{#each D.outflow.values as v, i (i)}<span>{v ? '−' + fmt(v, 0) : '–'}</span>{/each}<b>−{fmt(D.outflow.total, 0)}</b></div>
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
      <div class="kpi five">
        <div class="k lux"><span>План{pv.on ? ' в месяц' : ''}</span><b>{fmt(pv.total, 0)} ₴</b></div>
        <div class="k lux"><span>Факт{pv.on ? ' в месяц' : ' по плану'}</span><b>{fmt(pv.fact, 0)} ₴</b></div>
        <div class="k lux"><span>Сэкономлено{pv.on ? ' в мес.' : ''}</span><b class="pos">{fmt(pv.saved, 0)} ₴</b></div>
        <div class="k lux"><span>Перерасход{pv.on ? ' в мес.' : ''}</span><b class:neg={pv.over > 0}>{fmt(pv.over, 0)} ₴</b></div>
        <div class="k hero"><span>Исполнение</span><b class="gtx">{pv.total ? Math.round((pv.fact / pv.total) * 100) : 0}%</b><small>вне плана {fmt(pv.off, 0)} ₴{pv.on ? ' в мес.' : ''}</small></div>
      </div>
      <div class="tb">
        <div class="tt"><h2>План и факт по категориям расходов</h2><span>{period.label}</span></div>
        {#if pv.on}<p class="pn">Средний месяц: план делится на месяцы, где он задан, а факт — все траты категории за {act} мес. с данными.</p>
        {:else if plan.planMonths && plan.planMonths < plan.span}<p class="pn">План задан на {plan.planMonths} из {plan.span} мес. Факт сравнивается только с этими месяцами, а траты месяцев без плана показаны как «вне плана».</p>{/if}
        <div class="g pf th"><span>Категория</span><span>{pv.on ? 'План в мес.' : 'План'}</span><span>{pv.on ? 'Факт в мес.' : 'Факт'}</span><span>Остаток</span><span>Исполнение</span></div>
        {#each pv.rows as x (x.id)}
          {@const cat = R.cats.find((c) => c.id === x.id)}
          <div class="g pf rw">
            <span class="nm">{x.name}{#if !x.plan}<em>вне плана</em>{:else if x.extra}<em title="траты в месяцах, где план не задан">+{fmt(x.extra, 0)} вне плана</em>{/if}</span>
            <span class="mu">{x.plan ? fmt(x.plan, 0) : '–'}</span>
            <button disabled={!cat} onclick={() => open(`${x.name} · ${period.label}`, cat?.ops)}>{fmt(x.fact, 0)}</button>
            <span class:pos={x.left > 0} class:neg={x.left < 0}>{x.plan ? signed(x.left) : '–'}</span>
            <span class="ex">{#if x.plan}<span class="pb"><i class:over={x.used > 100} style:width="{Math.min(100, x.used)}%"></i></span><small class:neg={x.used > 100}>{x.used}%</small>{/if}</span>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</section>

<Drill bind:drill />

<style>
  section { padding: 0 16px 48px; display: flex; flex-direction: column; gap: 16px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; padding: 33px 4px 0; }
  .sub { font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; margin-bottom: 2px; }
  .db { display: flex; gap: 8px; padding-bottom: 4px; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; font-weight: 600; color: var(--text); background: var(--fill); white-space: nowrap; transition: box-shadow .2s; }
  .btn:hover { box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .55); }
  .btn :global(svg) { color: var(--gold); }
  .btn.gold { min-width: 150px; color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 6px 20px -8px rgba(232, 194, 119, .7), inset 0 1px 0 rgba(255, 255, 255, .6); }
  .btn:disabled { opacity: .5; }
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .tabs, .kinds { display: flex; gap: 2px; padding: 3px; border-radius: 99px; background: var(--fill); }
  .tabs button, .kinds button { height: 34px; padding: 0 18px; border-radius: 99px; font-size: 14px; font-weight: 600; color: var(--muted); white-space: nowrap; transition: color .2s, background .2s; }
  .tabs button { padding: 0 22px; }
  .tabs button.on, .kinds button.on { color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 4px 14px -6px rgba(232, 194, 119, .7); }
  .per { display: flex; align-items: center; gap: 6px; }
  .rg { display: flex; align-items: center; gap: 6px; color: var(--muted); }
  .rg input { height: 34px; padding: 0 10px; border-radius: 17px; border: 0; font: inherit; font-size: 14px; font-weight: 600; color: var(--text); background: var(--fill); color-scheme: dark; }
  .rg input:focus { outline: none; box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .7); }
  .pm { display: flex; align-items: center; justify-content: flex-end; gap: 12px; font-size: 13px; color: var(--muted); }
  .ar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: var(--gold); transform: rotate(90deg); }
  .ar.nx { transform: rotate(-90deg); }
  .ar:disabled { opacity: .35; }
  select { height: 38px; min-width: 170px; padding: 0 12px; border: 0; border-radius: 19px; background: var(--fill); color: var(--text); font: inherit; font-size: 14px; font-weight: 600; outline: 0; }
  .msg { text-align: center; color: var(--muted); padding: 40px 0; }
  .note { margin: -4px 6px 0; font-size: 12.5px; color: var(--muted); }

  .lux { position: relative; border-radius: 24px; color: #F4EEDD; background: linear-gradient(155deg, #1d1911, #0c0c0b 70%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .3), inset 0 0 0 .5px rgba(232, 194, 119, .38); }
  .hero { position: relative; border-radius: 24px; color: #F4EEDD; overflow: hidden; background: radial-gradient(120% 140% at 100% 0, rgba(244, 190, 90, .32), transparent 55%), linear-gradient(155deg, #2a2112, #0c0c0b 75%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .45), inset 0 0 0 .5px rgba(232, 194, 119, .6), 0 12px 34px -18px rgba(232, 194, 119, .6); }
  .gtx { background: linear-gradient(100deg, #E8C277, #FFF6D6 50%, #D9A542); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .kpi { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  .kpi.five { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .kpi.v { grid-template-columns: 1fr; }
  .k { padding: 14px 16px; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
  .k span { font-size: 12px; color: #9c9582; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .k b { font-size: clamp(17px, 1.65vw, 24px); font-weight: 700; letter-spacing: -.01em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .k small { font-size: 12px; color: #a99366; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .k b { overflow: hidden; text-overflow: ellipsis; }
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
  .osv { grid-template-columns: minmax(180px, 1.6fr) repeat(4, minmax(110px, 1fr)); }
  .mx { grid-template-columns: minmax(190px, 1.5fr) repeat(var(--n), minmax(86px, 1fr)) minmax(100px, 1fr); min-width: calc(330px + var(--n) * 94px); }
  .pv { grid-template-columns: minmax(200px, 1.6fr) repeat(var(--n), minmax(84px, 1fr)) minmax(100px, 1fr) 60px; min-width: calc(400px + var(--n) * 92px); }
  .pf { grid-template-columns: minmax(200px, 1.6fr) repeat(3, minmax(100px, 1fr)) minmax(180px, 1.3fr); }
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
  .pb { flex: 1; max-width: 140px; height: 7px; border-radius: 99px; background: rgba(255, 255, 255, .08); overflow: hidden; }
  .pb i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #F4DDA6, #D9A93F); }
  .pb i.over { background: linear-gradient(90deg, #E27D6E, #B4574A); }
  .ex small { width: 42px; font-size: 13px; text-align: right; }
  .ex small.neg { color: #FF8A7E; }

  .card { padding: 16px 20px; }
  .duo { display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr); gap: 14px; }
  .bars { height: 190px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 18px; align-items: end; }
  .bc { height: 100%; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .bc b { font-size: 12.5px; color: #E8C277; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .bc b.neg { color: #FF8A7E; }
  .bc .col { flex: 1; width: 100%; display: flex; align-items: flex-end; }
  .bc .col i { width: 100%; border-radius: 10px 10px 4px 4px; background: linear-gradient(180deg, #F6E3A1, #B8892B); transition: height .6s cubic-bezier(.3, .9, .3, 1); }
  .bc .col i.neg { background: linear-gradient(180deg, #E27D6E, #8f3f35); }
  .bc span { font-size: 12px; color: #9A917B; }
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
    .pf { grid-template-columns: minmax(150px, 1.5fr) repeat(3, minmax(72px, 1fr)) minmax(130px, 1.2fr); }
    .pf .pb { max-width: 90px; }
    .pm { flex-wrap: wrap; }
    .th { font-size: 10.5px; letter-spacing: .02em; }
  }
  .pn { margin: -4px 20px 10px; font-size: 12.5px; color: #a99366; }
</style>
