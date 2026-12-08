<script>
  import { _t, DAYS } from '../lib/i18n.js';
  // «Сводка» аналитики на компьютере: обзор и бывший «Финансовый отчёт» на одном листе.
  // Итог периода, здоровье, прогноз, месяцы, норма сбережений, траты по дням и категориям, деньги, платежи, выводы, магазины
  import { daysIn, ymOf, ymStart, ymEnd, spanLabel, MON, GEN, ruDate } from '../lib/report.js';
  import { fmt } from '../lib/format.js';
  import OpAvatar from '../lib/OpAvatar.svelte';

  let { r, open } = $props();

  const COL = ['#F6E3A1', '#D9A93F', '#B8862C', '#8A6212', '#5C4A22'];
  // бублик «Куда уходят деньги» — те же различимые цвета, что у доната трат на Главной
  const DCOL = ['#F6E3A1', '#E8B04A', '#C77B3A', '#E39A8A', '#8C7A4A'];
  let dh = $state(-1);
  const GLYPH = { bad: '!', good: '✓', warn: '◆', info: '★' };
  // советы: сначала тревожные, потом остальные; до шести штук
  const ORDER = { bad: 0, warn: 1, good: 2, info: 3 };
  const f = (v) => fmt(Math.round(Math.abs(v)), 0);
  const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(v);
  const k = (v) => (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1).replace('.', ',') + 'k' : String(Math.round(Math.abs(v))));
  const short = (d) => `${Number(d.slice(8, 10))} ${MON[ymOf(d) % 12].toLowerCase()}`;

  const P = $derived(r.period);
  const last = $derived(P.to < r.today ? P.to : r.today);
  const span = $derived(spanLabel(P.from, last, r.today).replace(/^за /, ''));
  const isMonth = $derived(P.kind === 'm' || (P.from === ymStart(ymOf(P.from)) && P.to === ymEnd(ymOf(P.from))));
  const N = $derived(daysIn(P.from, P.to));

  // итог: два кольца — доходы снаружи, расходы внутри, в масштабе большего
  const ring = $derived.by(() => {
    const mx = Math.max(r.inc, r.exp, 1);
    return { inc: Math.max(0.5, (r.inc / mx) * 100), exp: Math.max(0.5, (r.exp / mx) * 100), pct: r.inc > 0 ? Math.round((r.exp / r.inc) * 100) : null };
  });

  // накопительные расходы по дням + «ровно по плану» + «если тратить так же»
  const cum = $derived.by(() => {
    if (!r.days.length) return null;
    let s = 0;
    const pts = r.days.map((d) => { s += d.value; return { i: daysIn(P.from, d.day) - 1, v: s, day: d.day }; });
    const plan = r.plan.any ? r.plan.total : 0, proj = r.forecast?.total ?? 0;
    const top = Math.max(s, plan, proj, 1) * 1.12;
    const X = (i) => 14 + (N > 1 ? i / (N - 1) : 0) * 600, Y = (v) => 192 - (v / top) * 170;
    const line = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
    const end = pts.at(-1);
    const ticks = [0, Math.round((N - 1) / 4), Math.round((N - 1) / 2), Math.round(((N - 1) * 3) / 4), N - 1].map((i) => {
      const t = new Date(Date.UTC(+P.from.slice(0, 4), +P.from.slice(5, 7) - 1, +P.from.slice(8, 10) + i));
      return { x: X(i), t: isMonth ? String(t.getUTCDate()) : `${t.getUTCDate()} ${MON[t.getUTCMonth()].toLowerCase()}` };
    });
    return {
      line, area: `${line} L${X(end.i).toFixed(1)} 196 L${X(pts[0].i).toFixed(1)} 196 Z`,
      ex: X(end.i), ey: Y(end.v), sum: end.v, label: `${f(end.v)} ₴ · ${short(end.day)}`, right: X(end.i) > 420,
      plan: plan ? { y: Y(plan), v: plan } : null, proj: proj && end.i < N - 1 ? { x: X(N - 1), y: Y(proj), v: proj } : null, ticks
    };
  });

  // куда уходят деньги: четыре крупнейшие категории и остальное
  const donut = $derived.by(() => {
    const lead = r.cats.slice(0, 4);
    const rest = r.cats.slice(4);
    const list = lead.map((c, i) => ({ name: c.name, v: c.value, c: DCOL[i], change: c.change, ops: c.ops }));
    const rv = rest.reduce((s, c) => s + c.value, 0);
    if (rv > 0) list.push({ name: _t('Прочее'), v: rv, c: DCOL[4], change: null, ops: rest.flatMap((c) => c.ops) });
    const tot = list.reduce((s, x) => s + x.v, 0) || 1;
    let off = 0;
    // как на Главной: скруглённые концы съедают ~3.6 из 100, поэтому зазор 7 и сдвиг на половину зазора
    const gap = list.length > 1 ? 7 : 0, sh = list.length > 1 ? 3.5 : 0;
    return list.map((x, i) => { const p = (x.v / tot) * 100, l = Math.max(0.5, p - gap); const seg = { ...x, p: Math.round(p), da: `${l} ${100 - l}`, off: -(off + sh), dl: `${0.2 + i * 0.12}s` }; off += p; return seg; });
  });
  const mandP = $derived(r.exp > 0 ? Math.round((r.mand / r.exp) * 100) : 0);

  // месяцы: доходы и расходы, норма сбережений, средний расход в день
  const months = $derived.by(() => {
    const M = r.months.slice(-6);
    const mx = Math.max(1, ...M.flatMap((m) => [m.inc, m.exp]));
    const nowYm = ymOf(r.today);
    return M.map((m, i) => {
      const days = m.ym === nowYm ? Number(r.today.slice(8, 10)) : daysIn(ymStart(m.ym), ymEnd(m.ym));
      const rate = m.inc > 0 ? Math.round(((m.inc - m.exp) / m.inc) * 100) : null;
      return { label: MON[m.ym % 12], inc: m.inc, exp: m.exp, net: m.inc - m.exp, hi: (m.inc / mx) * 130, he: (m.exp / mx) * 130, rate, perDay: m.exp / Math.max(1, days), last: i === M.length - 1, dl: `${i * 70}ms` };
    });
  });
  const rateMax = $derived(Math.max(25, ...months.map((m) => Math.abs(m.rate ?? 0))));
  const pdMax = $derived(Math.max(1, ...months.map((m) => m.perDay)));

  // траты по дням: последние 31 день периода и лимит в день.
  // Идущий период показываем неделями (просьба владельца): до конца текущей недели, будущие дни — точки, без всего месяца
  const nextDay = (d) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  const kf = (v) => (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : String(Math.round(v)));
  const daily = $derived.by(() => {
    const D = r.days.slice(-31);
    if (!D.length) return null;
    const limit = r.plan.any && isMonth ? r.plan.total / N : r.avgDay;
    const mx = Math.max(1, limit, ...D.map((d) => d.value));
    const list = D.map((d) => ({ day: d.day, v: d.value, h: d.value > 0 ? Math.max(2.5, (d.value / mx) * 100) : 0, over: limit > 0 && d.value > limit }));
    // будущие дни до воскресенья текущей недели, но не дальше конца периода
    const last = D.at(-1).day;
    if (last < P.to) {
      let d = last;
      while ((new Date(d + 'T00:00:00Z').getUTCDay() || 7) !== 7) { d = nextDay(d); if (d > P.to) break; list.push({ day: d, fut: true }); }
    }
    const top = Math.max(...D.map((d) => d.value));
    const n = D.length, step = list.length > 16 ? 7 : list.length > 9 ? 2 : 1;
    return {
      list: list.map((d, i) => ({ ...d, base: d.over ? (limit / mx) * 100 : 0, lab: d.over ? kf(d.v) : '', tl: !d.fut && d.v === top && d.v > 0, ax: i === 0 || i === n - 1 || i === list.length - 1 || i % step === 0 ? String(Number(d.day.slice(8, 10))) : '', now: i === n - 1 && last < P.to, dl: `${i * 18}ms`, t: d.fut ? short(d.day) : `${short(d.day)}: ${f(d.v)} ₴` })),
      limit, ly: (limit / mx) * 100, over: D.filter((d) => limit > 0 && d.value > limit).length, n,
      fc: isMonth && last < P.to ? Math.round((r.exp / n) * N) : null
    };
  });
  const week = $derived.by(() => {
    const mx = Math.max(1, ...r.weekdays.map((w) => w.value));
    return r.weekdays.map((w, i) => ({ ...w, h: Math.max(4, (w.value / mx) * 100), top: w.value === mx && w.value > 0, dl: `${i * 60}ms` }));
  });
  const topWd = $derived(week.find((w) => w.top));

  // где лежат деньги
  const A = $derived(r.accounts);
  const fxUah = $derived(r.savings?.uah ?? 0);
  const where = $derived.by(() => {
    const parts = [[_t('Карты и наличные'), Math.max(0, A.cardsCash), 'linear-gradient(90deg,#F4DDA6,#D9A93F)'], [_t('Конверты'), Math.max(0, A.envs), 'linear-gradient(90deg,#C99A3C,#8f6a22)'], [_t('Валюта'), Math.max(0, fxUah), 'linear-gradient(90deg,#9BE3A6,#3e8a4c)']];
    return parts.filter((p) => p[1] > 0);
  });
  const cur = (c) => ({ USD: '$', EUR: '€', UAH: '₴', PLN: 'zł', GBP: '£' })[c] ?? c;

  const pays = $derived(r.upcoming.slice(0, 5).map((p) => ({ ...p, d: Number(p.date.slice(8, 10)), m: MON[ymOf(p.date) % 12].toLowerCase(), in: daysIn(r.today, p.date) - 1 })));
  const payTotal = $derived(r.upcoming.reduce((s, p) => s + p.amount, 0));
  const shops = $derived(r.merchants.slice(0, 5));
  const health = $derived(r.health);
  const tipList = $derived([...r.notes].sort((a, b) => (ORDER[a.tone] ?? 4) - (ORDER[b.tone] ?? 4)).slice(0, 6));
  const hText = (s) => (s >= 80 ? _t('Отлично') : s >= 60 ? _t('Хорошо') : s >= 40 ? _t('Так себе') : _t('Слабо'));
  const inDays = (n) => (n === 0 ? _t('сегодня') : n === 1 ? _t('завтра') : _t('через {a} дн', { a: n }));
</script>

<div class="sv">
  <!-- 1. итог и советы, под ними ключевые показатели -->
  <section class="hero c5 col rise">
    <i class="au"></i>
    <div class="cap"><span class="dot"></span>{_t('Итог')} · {span}</div>
    <div class="hr">
      <div class="rg">
        <svg viewBox="0 0 120 120" width="150" height="150" aria-hidden="true">
          <circle cx="60" cy="60" r="56" fill="none" stroke="rgba(232,194,119,.2)" stroke-width=".6" stroke-dasharray="1 3" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(126,208,138,.12)" stroke-width="9" />
          <circle cx="60" cy="60" r="34" fill="none" stroke="rgba(232,194,119,.12)" stroke-width="9" />
          <circle class="arc" cx="60" cy="60" r="46" fill="none" pathLength="100" stroke="#7ED08A" stroke-width="9" stroke-linecap="round" stroke-dasharray="{ring.inc} 100" />
          <circle class="arc b" cx="60" cy="60" r="34" fill="none" pathLength="100" stroke="#E8C277" stroke-width="9" stroke-linecap="round" stroke-dasharray="{ring.exp} 100" />
        </svg>
        <div class="orb"><i></i></div>
        <div class="rc">
          {#if ring.pct != null}<b class:neg={ring.pct > 100}>{ring.pct}%</b><small>{_t('от дохода')}</small>{:else}<b>—</b><small>{_t('нет дохода')}</small>{/if}
        </div>
      </div>
      <div class="hv">
        <div class="sm hm">{_t('Остаток за период')}</div>
        <div class="big" class:neg={r.saldo < 0} class:pos={r.saldo > 0}>{sg(r.saldo)} <span>₴</span></div>
        <div class="kv"><i style:background="#7ED08A"></i><span>{_t('Доходы')}</span><b class="pos">+{f(r.inc)} ₴</b></div>
        <div class="kv"><i style:background="#E8C277"></i><span>{_t('Расходы')}</span><b>−{f(r.exp)} ₴</b></div>
      </div>
    </div>
    {#if r.expChange != null}
      <div class="ch"><span class="chip" class:dn={r.expChange > 0} class:up={r.expChange <= 0}>{r.expChange > 0 ? '▲' : '▼'} {Math.abs(r.expChange)}%</span><span class="sm">{_t('расходы')} {r.expChange > 0 ? _t('выше') : _t('ниже')}, {_t('чем')} {r.prevLabel}</span></div>
    {:else}
      <div class="ch"><span class="sm">{_t('Средний расход в день')} — {f(r.avgDay)} ₴</span></div>
    {/if}
    <div class="hs">
      <div><span>{_t('В день')}</span><b>{f(r.avgDay)} ₴</b></div>
      <div><span>{_t('Откладываешь')}</span><b class:pos={(r.rate ?? 0) >= 20} class:neg={(r.rate ?? 0) < 0}>{r.rate == null ? '—' : r.rate + '%'}</b></div>
      <div><span>{r.forecast ? _t('До конца') : _t('Дней')}</span><b>{r.forecast ? r.forecast.left : r.days.length} {_t('дн')}</b></div>
    </div>
  </section>



  <section class="tips c7 rise" style:--d="60ms">
    <div class="tt"><h2>{_t('Советы')}</h2><span class="sm mu">{span}</span></div>
    <div class="tg">
      {#each tipList as n, i (i)}
        <div class="tp {n.tone}" style:--d="{200 + i * 90}ms"><span class="ti">{GLYPH[n.tone] ?? '•'}</span><span>{n.text}</span></div>
      {:else}<p class="mu sm em">{_t('Пока без советов: мало операций')}</p>{/each}
    </div>
  </section>

  <section class="lux c4 col rise" style:--d="100ms">
    <div class="tt"><h2>{_t('Финансовое здоровье')}</h2>{#if health.score != null}<span class="sm mu">{hText(health.score)}</span>{/if}</div>
    {#if health.score != null}
      <div class="gauge">
        <svg viewBox="0 0 200 110" width="190" height="104" aria-hidden="true">
          <defs><linearGradient id="svg-hg" x1="0" x2="1"><stop offset="0" stop-color="#FF8A7E" /><stop offset=".5" stop-color="#F6C979" /><stop offset="1" stop-color="#7ED08A" /></linearGradient></defs>
          <path d="M18 100 A82 82 0 0 1 182 100" fill="none" stroke="rgba(232,194,119,.12)" stroke-width="14" stroke-linecap="round" />
          <path class="arc" d="M18 100 A82 82 0 0 1 182 100" fill="none" stroke="url(#svg-hg)" stroke-width="14" stroke-linecap="round" pathLength="100" stroke-dasharray="{Math.max(0.5, health.score)} 100" />
        </svg>
        <div class="gv"><b class="gtx">{health.score}</b><span class="sm mu"> {_t('из 100')}</span></div>
      </div>
      {#each health.parts as p (p.name)}
        <div class="pp" title={p.rule}><span>{p.name}</span><span class="bar"><i class:ok={p.got / p.max >= 0.75} class:w={p.got / p.max < 0.75 && p.got / p.max >= 0.35} class:o={p.got / p.max < 0.35} style:width="{Math.max(3, (p.got / p.max) * 100)}%"></i></span><em>{p.text}</em><b>{p.got}/{p.max}</b></div>
      {/each}
    {:else}
      <p class="mu sm">{_t('Пока мало данных: нужен хотя бы месяц операций')}</p>
    {/if}
  </section>
  <section class="lux c4 col rise" style:--d="120ms">
    {#if r.forecast}
      <h2>{_t('Прогноз до конца периода')}</h2>
      <div class="sm mu">{_t('Расходы составят')}</div>
      <div class="mid">≈ {f(r.forecast.total)} ₴</div>
      <div class="kv"><span>{_t('Останется')}</span><b class:neg={r.forecast.rest < 0} class:pos={r.forecast.rest > 0}>≈ {sg(r.forecast.rest)} ₴</b></div>
      <div class="pulse-box" class:bad={!r.forecast.perDay}>
        <div class="pl"><span class="pulse"></span>{_t('Можно тратить в день')}</div>
        <b>{r.forecast.perDay ? f(r.forecast.perDay) + ' ₴' : '0 ₴'}</b>
      </div>
      <div class="sm mu">{_t('обычно')} {f(r.forecast.usual)} ₴ {_t('в день · осталось')} {r.forecast.left} {_t('дн')}</div>
    {:else}
      <h2>{_t('Расход в день')}</h2>
      <div class="sm mu">{_t('В среднем за период')}</div>
      <div class="mid">{f(r.avgDay)} ₴</div>
      {#if r.topDay}<div class="kv"><span>{_t('Самый дорогой день')}</span><b>{f(r.topDay.value)} ₴</b></div><div class="sm mu">{ruDate(r.topDay.day)}</div>{/if}
      <div class="pulse-box"><div class="pl"><span class="pulse"></span>{_t('Сальдо периода')}</div><b class:neg={r.saldo < 0}>{sg(r.saldo)} ₴</b></div>
    {/if}
  </section>
  <section class="lux c4 col l3 rise" style:--d="180ms">
    <div class="tt"><h2>{_t('Где лежат деньги')}</h2><span class="sm mu">{_t('сейчас')}</span></div>
    <div class="mid gtx">{f(r.savings?.all ?? A.homeTotal)} ₴</div>
    {#if where.length}<div class="sp wh">{#each where as w (w[0])}<i style:flex={w[1]} style:background={w[2]}></i>{/each}</div>{/if}
    <div>
      <div class="kv"><span>{_t('Карты и наличные')}</span><b>{f(A.cardsCash)} ₴</b></div>
      <div class="kv"><span>{_t('Конверты')}</span><b>{f(A.envs)} ₴</b></div>
      {#each r.savings?.byCurrency ?? [] as c (c.currency)}<div class="kv"><span>{_t('Валюта')} · {cur(c.currency)} {fmt(c.balance, 0)}</span><b>{r.savings.uah != null ? '≈ ' + f(r.savings.list.filter((x) => x.currency === c.currency).reduce((s, x) => s + (x.uah ?? 0), 0)) + ' ₴' : '—'}</b></div>{/each}
      {#if A.debts.length}<div class="kv"><span>{_t('Долги')}</span><b class="neg">−{f(A.debtUah)} ₴</b></div>{/if}
    </div>
    {#if r.savings?.share != null}<div class="sm mu ft">{_t('В валюте')} {r.savings.share}% {_t('всех денег. В доходы и расходы валюта не входит')}</div>{/if}
  </section>

  <!-- 2. месяцы и норма сбережений -->
  <section class="lux c7 col rise" style:--d="160ms">
    <div class="tt"><h2>{_t('Доходы и расходы')}</h2><span class="lgd"><span class="pos">● {_t('доходы')}</span><span class="neg">● {_t('расходы')}</span><span class="gd">● {_t('остаток')}</span></span></div>
    <div class="fl" style:--n={months.length}>
      <div class="gl"><i></i><i></i><i></i></div>
      {#each months as m (m.label)}
        <div class="fm">
          <div class="pr"><i class="gi" style:height="{Math.max(2, m.hi)}px" style:animation-delay={m.dl} title={_t('Доходы: {a} ₴', { a: f(m.inc) })}></i><i class="ge" style:height="{Math.max(2, m.he)}px" style:animation-delay={m.dl} title={_t('Расходы: {a} ₴', { a: f(m.exp) })}></i></div>
          <span class="nc" class:on={m.last} class:ng={m.net < 0}>{m.net < 0 ? '−' : '+'}{k(m.net)}</span>
          <span class="ml">{m.label}</span>
        </div>
      {/each}
    </div>
    <div class="tri"><div><span>{_t('Доходы за период')}</span><b class="pos">+{f(r.inc)} ₴</b></div><div><span>{_t('Расходы за период')}</span><b class="neg">−{f(r.exp)} ₴</b></div><div><span>{_t('Остаток')}</span><b class="gd" class:neg={r.saldo < 0}>{sg(r.saldo)} ₴</b></div></div>
  </section>

  <section class="lux c5 col rise" style:--d="200ms">
    <div class="tt"><h2>{_t('Норма сбережений')}</h2><span class="sm gd">{_t('цель 20')}%</span></div>
    <div class="rt" style:--n={months.length}>
      <div class="goal" style:bottom="calc(24px + {(20 / rateMax) * 110}px)"></div>
      {#each months as m (m.label)}
        <div class="rc2">
          <b class:pos={(m.rate ?? 0) >= 20} class:neg={(m.rate ?? 0) < 0}>{m.rate == null ? '—' : m.rate + '%'}</b>
          <i class:ok={(m.rate ?? 0) >= 20} class:ng={(m.rate ?? 0) < 0} style:height="{Math.max(3, (Math.abs(m.rate ?? 0) / rateMax) * 110)}px" style:animation-delay={m.dl}></i>
          <span>{m.label}</span>
        </div>
      {/each}
    </div>
    <div class="sm mu">{_t('Сколько дохода остаётся после трат. 20% и выше — зелёная зона')}</div>
  </section>

  <!-- 3. расходы нарастающим итогом и категории -->
  <section class="lux c7 col rise" style:--d="240ms">
    <div class="tt"><h2>{_t('Расходы с начала периода')}</h2><span class="sm mu">{_t('нарастающим итогом')}, ₴</span></div>
    {#if cum}
      <svg class="cm" viewBox="0 0 640 214" aria-hidden="true">
        <defs><linearGradient id="svg-ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8C277" stop-opacity=".35" /><stop offset="1" stop-color="#E8C277" stop-opacity="0" /></linearGradient></defs>
        <g stroke="rgba(255,255,255,.06)"><line x1="0" y1="50" x2="640" y2="50" /><line x1="0" y1="110" x2="640" y2="110" /><line x1="0" y1="170" x2="640" y2="170" /></g>
        {#if cum.plan}<path d="M14 192 L614 {cum.plan.y}" stroke="#9A917B" stroke-width="1.5" stroke-dasharray="5 6" fill="none" /><text x="612" y={cum.plan.y - 8} fill="#9A917B" font-size="12" text-anchor="end">{_t('план')} {f(cum.plan.v)}</text>{/if}
        <path class="area" d={cum.area} fill="url(#svg-ar)" />
        <path class="line" d={cum.line} stroke="#F6E3A1" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" pathLength="1000" />
        {#if cum.proj}<path class="fade" d="M{cum.ex} {cum.ey} L{cum.proj.x} {cum.proj.y}" stroke="#FF8A7E" stroke-width="2" stroke-dasharray="2 6" fill="none" stroke-linecap="round" /><text class="fade" x="612" y={Math.max(14, cum.proj.y - 8)} fill="#FF8A7E" font-size="12" text-anchor="end">≈ {f(cum.proj.v)}</text>{/if}
        <circle class="fade" cx={cum.ex} cy={cum.ey} r="5" fill="#FFF6D6" style="filter: drop-shadow(0 0 6px #F6E3A1)" />
        <text class="fade" x={cum.right ? cum.ex - 12 : cum.ex + 12} y={cum.ey + 20} fill="#F4EEDD" font-size="13" font-weight="700" text-anchor={cum.right ? 'end' : 'start'}>{cum.label}</text>
        <g fill="#7D7560" font-size="11">{#each cum.ticks as t, i (i)}<text x={t.x} y="211" text-anchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}>{t.t}</text>{/each}</g>
      </svg>
      <div class="lg"><span><i style:background="#F6E3A1"></i>{_t('Факт')}</span>{#if cum.plan}<span><i style:background="#9A917B"></i>{_t('Ровно по плану')}</span>{/if}{#if cum.proj}<span><i style:background="#FF8A7E"></i>{_t('Если тратить так же')}</span>{/if}</div>
    {:else}<p class="mu sm em">{_t('За этот период трат нет')}</p>{/if}
  </section>

  <section class="lux c5 col rise" style:--d="280ms">
    <div class="tt"><h2>{_t('Куда уходят деньги')}</h2><span class="sm mu">{f(r.exp)} ₴</span></div>
    {#if donut.length}
      <div class="dn">
        <div class="dr">
          <svg viewBox="0 0 120 120" width="150" height="150" aria-hidden="true">
            <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(232,194,119,.08)" stroke-width="10" />
            <circle cx="60" cy="60" r="35" fill="#15120b" stroke="rgba(232,194,119,.18)" stroke-width=".6" />
            {#each donut as s, i (s.name)}<circle class="dsg" class:dim={dh >= 0 && dh !== i} role="presentation" onmouseenter={() => (dh = i)} onmouseleave={() => (dh = -1)} onclick={() => open?.(`${s.name} · ${r.period.label}`, s.ops)} cx="60" cy="60" r="44" fill="none" pathLength="100" stroke={s.c} stroke-width="10" stroke-linecap="round" stroke-dashoffset={s.off} stroke-dasharray={s.da} style:animation-delay={s.dl} />{/each}
          </svg>
          <!-- без крупной цифры в кольце; при наведении на строку — её доля -->
          <div class="rc dc"><small>{dh >= 0 ? donut[dh].p + '%' : _t('ТОП-') + donut.length}</small><b>{dh >= 0 ? donut[dh].name : _t('категорий')}</b></div>
        </div>
        <div class="crs">
          {#each donut as c, ci (c.name)}
            <button class="cr" class:dim={dh >= 0 && dh !== ci} onmouseenter={() => (dh = ci)} onmouseleave={() => (dh = -1)} onclick={() => open?.(`${c.name} · ${r.period.label}`, c.ops)}><i style:background={c.c}></i><span>{c.name}</span><b>{f(c.v)} ₴</b>{#if c.change != null}<em class:neg={c.change > 0} class:pos={c.change < 0}>{c.change > 0 ? '+' : c.change < 0 ? '−' : ''}{Math.abs(c.change)}%</em>{:else}<em class="mu">{c.p}%</em>{/if}</button>
          {/each}
          {#if r.comparable}<div class="sm mu cap2">{_t('справа — изменение к прошлому периоду')}</div>{/if}
        </div>
      </div>
      <div class="kt">
        <div class="sm mu">{_t('Характер трат')}</div>
        <div class="sp"><i class="grow-x" style:flex={Math.max(1, mandP)}></i><i style:flex={Math.max(1, 100 - mandP)}></i></div>
        <div class="lg"><span><i style:background="#E8C277"></i>{_t('Обязательные')} {mandP}% · {f(r.mand)} ₴</span><span><i style:background="#E07A3C"></i>{_t('Необязательные')} {100 - mandP}% · {f(r.opt)} ₴</span></div>
      </div>
    {:else}<p class="mu sm em">{_t('Расходов нет')}</p>{/if}
  </section>

  <!-- 4. по дням и по дням недели -->
  <section class="lux c7 col rise" style:--d="320ms">
    <div class="tt"><h2>{_t('Расходы по дням')}</h2>{#if daily}<span class="sm mu">{daily.n} {_t('дн · пунктир')} — {r.plan.any && isMonth ? _t('план') : _t('среднее')} {f(daily.limit)} ₴ {_t('в день')}</span>{/if}</div>
    {#if daily}
      <div class="dd">
        {#if daily.limit > 0}<div class="lim" style:bottom="{daily.ly}%"><span>{f(daily.limit)}</span></div>{/if}
        {#each daily.list as d, i (d.day)}
          <div class="dc2" title={d.t}>
            {#if d.fut}<em class="fd"></em>
            {:else if d.h > 0}
              {#if d.lab}<small class="dv" class:tl={d.tl} style:bottom="calc({d.h}% + 4px)">{d.lab}</small>{/if}
              <i class:ov={d.over} style:height="{d.h}%" style:--b="{d.base > 0 ? (d.base / d.h) * 100 : 100}%" style:animation-delay={d.dl}></i>
            {:else}<em class="fd"></em>
            {/if}
          </div>
        {/each}
      </div>
      <div class="ax2">{#each daily.list as d (d.day)}<span class:on={d.now}>{d.ax}</span>{/each}</div>
      <div class="tri" class:q4={daily.fc != null}><div><span>{_t('В среднем за день')}</span><b>{f(r.avgDay)} ₴</b></div><div><span>{_t('Самый дорогой')}</span><b>{r.topDay ? `${f(r.topDay.value)} ₴ · ${short(r.topDay.day)}` : '—'}</b></div><div><span>{_t('Дней выше')} {r.plan.any && isMonth ? _t('плана') : _t('среднего')}</span><b class:neg={daily.over > daily.n / 3}>{daily.over} {_t('из')} {daily.n}</b></div>{#if daily.fc != null}<div><span>{_t('Прогноз на месяц')}</span><b>{f(daily.fc)} ₴</b></div>{/if}</div>
    {:else}<p class="mu sm em">{_t('Трат по дням нет')}</p>{/if}
  </section>

  <section class="lux c5 col rise" style:--d="360ms">
    <div class="tt"><h2>{_t('По дням недели')}</h2><span class="sm mu">{_t('в среднем за день')}</span></div>
    <div class="wk">
      {#each week as w (w.name)}<div><small class:on={w.top}>{k(w.value)}</small><i class:top={w.top} style:height="{w.h}%" style:animation-delay={w.dl}></i><span class:on={w.top}>{w.name}</span></div>{/each}
    </div>
    {#if topWd}<div class="sm hm">{_t('Самый дорогой день')} — {DAYS[week.indexOf(topWd)]}: {f(topWd.value)} ₴ {_t('в среднем')}</div>{/if}
  </section>






  <!-- платежи, магазины, расход в день -->
  <section class="lux c4 col rise" style:--d="440ms">
    <div class="tt"><h2>{_t('Платежи на 30 дней')}</h2>{#if pays.length}<span class="sm mu">{f(payTotal)} ₴</span>{/if}</div>
    {#each pays as p (p.name + p.date)}
      <div class="pay"><div class="dt"><b>{p.d}</b><small>{p.m}</small></div><OpAvatar name={p.name} icon="sync" size={28} lazy /><span>{p.name}<em>{inDays(p.in)}</em></span><b>{f(p.amount)} ₴</b></div>
    {:else}<p class="mu sm em">{_t('Регулярных платежей в ближайшие 30 дней нет')}</p>{/each}
  </section>
  <section class="lux c4 col rise" style:--d="520ms">
    <div class="tt"><h2>{_t('Топ магазинов')}</h2><span class="sm mu">{_t('по сумме')}</span></div>
    {#each shops as m (m.name)}
      <div class="mr"><OpAvatar name={m.name} icon="cart" size={32} lazy /><div class="m"><div><span>{m.name} <small>· {m.count} {_t('оп.')}</small></span><b>{f(m.value)} ₴</b></div><div class="bar"><i style:width="{(m.value / shops[0].value) * 100}%"></i></div></div></div>
    {:else}<p class="mu sm em">{_t('Магазинов в операциях нет')}</p>{/each}
  </section>
  <section class="lux c4 col l3 rise" style:--d="560ms">
    <div class="tt"><h2>{_t('Средний расход в день')}</h2><span class="sm mu">{_t('по месяцам')}</span></div>
    <div class="pd" style:--n={months.length}>
      {#each months as m (m.label)}<div><b class:on={m.last}>{f(m.perDay)}</b><i class:on={m.last} style:height="{Math.max(3, (m.perDay / pdMax) * 100)}%" style:animation-delay={m.dl}></i><span>{m.label}</span></div>{/each}
    </div>
  </section>
</div>

<style>
  .sv { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px; color: #F4EEDD; }
  .c3 { grid-column: span 3; } .c4 { grid-column: span 4; } .c5 { grid-column: span 5; } .c6 { grid-column: span 6; } .c7 { grid-column: span 7; }
  section { position: relative; min-width: 0; border-radius: 26px; padding: 18px 20px; overflow: hidden; }
  .lux { background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .24), 0 18px 40px rgba(184, 134, 44, .07); }
  .hero { padding: 22px; background: radial-gradient(120% 140% at 85% 0%, #2b2310, #101010 62%); box-shadow: 0 0 0 .5px rgba(232, 194, 119, .45), 0 14px 30px -16px rgba(232, 194, 119, .35), inset 0 1px 0 rgba(255, 232, 160, .35); }
  .hero::before, .hero::after { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none; background: conic-gradient(from var(--a), transparent 0deg, transparent 250deg, rgba(232, 194, 119, .25) 300deg, rgba(255, 236, 170, .95) 345deg, transparent 360deg); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); animation: svOrb 7s linear infinite; }
  .hero::after { display: none; } /* размытая копия рамки перерисовывалась каждый кадр */
  .hero { contain: paint; }
  @keyframes svOrb { to { --a: 360deg; } }
  .au { position: absolute; right: -40px; top: -60px; width: 220px; height: 220px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .3), rgba(244, 190, 90, 0) 66%); animation: svBr 6s ease-in-out infinite; pointer-events: none; }
  @keyframes svBr { 50% { transform: scale(1.2); opacity: .6; } }
  .col { display: flex; flex-direction: column; gap: 10px; }
  h2 { margin: 0; font-size: 17px; font-weight: 600; white-space: nowrap; }
  .tt { display: flex; align-items: baseline; gap: 10px; }
  .tt h2 { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .tt > span { white-space: nowrap; }
  .sm { font-size: 12.5px; } .mu { color: #9A917B; } .hm { color: #a99366; } .gd { color: #E8C277; }
  .pos { color: #7ED08A; } .neg { color: #FF8A7E; }
  .em { margin: auto 0; text-align: center; padding: 20px 0; }
  .gtx { background: linear-gradient(100deg, #B8892B 0%, #F6E3A1 45%, #FFF6D6 60%, #E8C277 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .mid { font-size: 28px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .rise { animation: svRise .55s cubic-bezier(.2, .8, .2, 1) both; animation-delay: var(--d, 0ms); }
  @keyframes svRise { from { opacity: 0; transform: translateY(12px); } }
  .arc { animation: svArc 1.4s cubic-bezier(.3, .8, .2, 1) .25s both; }
  .arc.b { animation-delay: .6s; }
  @keyframes svArc { from { stroke-dasharray: 0 100; } }
  .bar { display: block; height: 8px; border-radius: 99px; background: rgba(232, 194, 119, .14); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #F4DDA6, #D9A93F); animation: svGx 1s cubic-bezier(.3, .8, .2, 1) .3s both; transform-origin: left; }
  .bar i.o { background: linear-gradient(90deg, #E27D6E, #B4574A); } .bar i.w { background: linear-gradient(90deg, #F6C979, #E0913A); } .bar i.ok { background: linear-gradient(90deg, #9BE3A6, #4DB86A); }
  @keyframes svGx { from { transform: scaleX(0); } }
  @keyframes svGy { from { transform: scaleY(0); } }
  @keyframes svFd { from { opacity: 0; } }

  .cap { position: relative; display: flex; align-items: center; gap: 7px; font-size: 12px; color: #a99366; white-space: nowrap; }
  .dot { position: relative; width: 6px; height: 6px; border-radius: 50%; background: #E8C277; flex: none; }
  .dot::after, .pulse::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: svPl 2.2s ease-out infinite; }
  @keyframes svPl { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(3.4); opacity: 0; } }
  .hr { position: relative; display: flex; align-items: center; gap: 22px; margin-top: 10px; }
  .rg, .dr { position: relative; width: 150px; height: 150px; flex: none; }
  .rg svg, .dr svg { transform: rotate(-90deg); }
  .orb { position: absolute; inset: 0; animation: svSpin 10s linear infinite; pointer-events: none; }
  .orb i { position: absolute; left: 50%; top: -1px; width: 7px; height: 7px; margin-left: -3.5px; border-radius: 50%; background: #FFF6D6; box-shadow: 0 0 10px 3px rgba(246, 227, 161, .8); }
  @keyframes svSpin { to { transform: rotate(360deg); } }
  .rc { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .rc b { font-size: 20px; font-weight: 700; line-height: 1; color: #F6E3A1; }
  .rc b.neg { color: #FF8A7E; }
  .rc small { font-size: 10.5px; color: #a99366; margin-top: 3px; max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dr .rc b { font-size: 22px; }
  .hv { flex: 1; min-width: 0; }
  .big { font-size: 38px; font-weight: 700; letter-spacing: -.02em; margin: 2px 0 8px; white-space: nowrap; font-variant-numeric: tabular-nums; color: #F6E3A1; }
  .big span { font-size: 20px; }
  .kv { display: flex; align-items: center; gap: 9px; padding: 8px 0; font-size: 14px; white-space: nowrap; }
  .kv + .kv { border-top: .5px solid rgba(232, 194, 119, .14); }
  .kv i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .kv > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: #cfc8b3; }
  .kv b { font-size: 15px; font-variant-numeric: tabular-nums; }
  .ch { position: relative; display: flex; align-items: center; gap: 10px; margin-top: 4px; color: #cfc8b3; white-space: nowrap; overflow: hidden; }
  .hs { position: relative; margin-top: auto; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding-top: 14px; border-top: .5px solid rgba(232, 194, 119, .2); }
  .hs span { display: block; font-size: 11.5px; color: #a99366; white-space: nowrap; }
  .hs b { font-size: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .chip { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12.5px; font-weight: 600; white-space: nowrap; flex: none; }
  .chip.up { background: rgba(126, 208, 138, .14); color: #7ED08A; } .chip.dn { background: rgba(255, 138, 126, .14); color: #FF8A7E; }

  .gauge { position: relative; display: flex; justify-content: center; height: 104px; }
  .gv { position: absolute; bottom: 0; left: 0; right: 0; text-align: center; }
  .gv b { font-size: 30px; font-weight: 700; }
  .pp { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #cfc8b3; white-space: nowrap; }
  .pp > span:first-child { width: 128px; flex: none; overflow: hidden; text-overflow: ellipsis; }
  .pp .bar { flex: 1; min-width: 40px; }
  .pp em { font-style: normal; font-size: 12px; color: #9A917B; min-width: 48px; text-align: right; }
  .pp b { width: 40px; text-align: right; color: #F4EEDD; font-variant-numeric: tabular-nums; }

  .pulse-box { margin-top: auto; padding: 12px 14px; border-radius: 16px; background: rgba(126, 208, 138, .08); box-shadow: inset 0 0 0 .5px rgba(126, 208, 138, .3); }
  .pulse-box.bad { background: rgba(255, 138, 126, .08); box-shadow: inset 0 0 0 .5px rgba(255, 138, 126, .3); }
  .pulse-box b { display: block; font-size: 24px; font-weight: 700; color: #7ED08A; margin-top: 4px; white-space: nowrap; }
  .pulse-box.bad b, .pulse-box b.neg { color: #FF8A7E; }
  .pl { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #cfc8b3; white-space: nowrap; }
  .pulse { position: relative; width: 8px; height: 8px; border-radius: 50%; background: #7ED08A; flex: none; }

  .lgd { display: flex; gap: 14px; font-size: 12.5px; }
  .fl { position: relative; flex: 1; min-height: 190px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 14px; align-items: end; margin-top: 6px; }
  .gl { position: absolute; left: 0; right: 0; bottom: 52px; height: 130px; display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; }
  .gl i { border-top: 1px dashed rgba(255, 255, 255, .07); }
  .fm { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .pr { display: flex; gap: 5px; align-items: flex-end; height: 130px; }
  .pr i { width: 22px; border-radius: 7px 7px 3px 3px; transform-origin: bottom; animation: svGy .9s cubic-bezier(.2, .9, .3, 1) both; }
  .gi { background: linear-gradient(180deg, #9BE3A6, #3e8a4c); } .ge { background: linear-gradient(180deg, #FF8A7E, #8a3a30); }
  .nc { padding: 2px 8px; border-radius: 99px; font-size: 12px; font-weight: 700; white-space: nowrap; background: rgba(232, 194, 119, .14); color: #E8C277; }
  .nc.ng { background: rgba(255, 138, 126, .14); color: #FF8A7E; }
  .nc.on { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; }
  .nc.on.ng { background: linear-gradient(180deg, #FF9F93, #C9655A); color: #1a0d0b; }
  .ml { font-size: 12.5px; color: #9A917B; }
  .tri { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding-top: 12px; border-top: .5px solid rgba(232, 194, 119, .14); }
  .tri span { display: block; font-size: 12px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tri b { font-size: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }

  .rt { position: relative; flex: 1; min-height: 170px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 10px; align-items: end; margin-top: 6px; }
  .goal { position: absolute; left: 0; right: 0; border-top: 1px dashed rgba(126, 208, 138, .5); pointer-events: none; }
  .rc2 { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
  .rc2 b { font-size: 12.5px; color: #E8C277; white-space: nowrap; }
  .rc2 b.pos { color: #7ED08A; } .rc2 b.neg { color: #FF8A7E; }
  .rc2 i { width: 100%; max-width: 34px; border-radius: 8px 8px 3px 3px; background: linear-gradient(180deg, #F6E3A1, #B8892B); transform-origin: bottom; animation: svGy .9s cubic-bezier(.2, .9, .3, 1) both; }
  .rc2 i.ok { background: linear-gradient(180deg, #9BE3A6, #3e8a4c); } .rc2 i.ng { background: linear-gradient(180deg, #FF8A7E, #8a3a30); }
  .rc2 span { font-size: 12.5px; color: #9A917B; height: 18px; }

  .cm { width: 100%; height: auto; display: block; }
  .line { stroke-dasharray: 1000; animation: svLn 1.8s cubic-bezier(.3, .8, .2, 1) .2s both; }
  @keyframes svLn { from { stroke-dashoffset: 1000; } to { stroke-dashoffset: 0; } }
  .area { animation: svFd 1s ease .9s both; }
  .fade { animation: svFd .6s ease 1.4s both; }
  .lg { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12px; color: #cfc8b3; white-space: nowrap; }
  .lg i { display: inline-block; width: 10px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }

  .dn { display: flex; align-items: center; gap: 20px; }
  .crs { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .cr { display: flex; align-items: center; gap: 10px; width: 100%; padding: 4px 6px; margin: 0 -6px; border-radius: 9px; font-size: 13.5px; white-space: nowrap; color: inherit; text-align: left; transition: background .15s; }
  .cr:hover { background: rgba(232, 194, 119, .08); }
  .cr i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .cr { transition: background .15s, opacity .2s; } .cr.dim { opacity: .45; }
  /* сегменты бублика: появляются по очереди (без анимации stroke-dasharray — в Safari она ломает доли) */
  .dsg { transition: opacity .2s; animation: svSeg .6s ease-out both; } .dsg.dim { opacity: .3; }
  @keyframes svSeg { from { opacity: 0; } }
  .dc { pointer-events: none; } .dsg { cursor: pointer; }
  .dc small { font-size: 9.5px; letter-spacing: .08em; color: #9A917B; margin: 0 0 3px; }
  .dc b { font-size: 11.5px !important; font-weight: 600; color: #E8C277; max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cr span { flex: 1; min-width: 0; color: #cfc8b3; overflow: hidden; text-overflow: ellipsis; }
  .cr b { font-variant-numeric: tabular-nums; }
  .cr em { width: 46px; text-align: right; font-style: normal; font-size: 12px; }
  .cap2 { margin-top: 2px; }
  .kt { margin-top: auto; padding-top: 12px; border-top: .5px solid rgba(232, 194, 119, .14); display: flex; flex-direction: column; gap: 8px; }
  .sp { display: flex; height: 10px; border-radius: 99px; overflow: hidden; gap: 3px; }
  .sp i { display: block; background: #E07A3C; }
  .sp i.grow-x { background: linear-gradient(90deg, #F6E3A1, #D9A93F); transform-origin: left; animation: svGx 1s cubic-bezier(.3, .8, .2, 1) .4s both; }
  .sp.wh { height: 14px; }
  .sp.wh i { border-radius: 99px; transform-origin: left; animation: svGx 1s cubic-bezier(.3, .8, .2, 1) .4s both; }

  .dd { position: relative; flex: 1; min-height: 140px; display: flex; gap: 4px; align-items: flex-end; margin-top: 22px; }
  /* по дням: тонкие капсулы; часть выше плана — красная, над такими днями сумма; будущие дни недели — точки */
  .dc2 { position: relative; flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
  .dd i { display: block; width: 100%; max-width: 12px; border-radius: 99px; transform-origin: bottom; animation: svGy .7s cubic-bezier(.2, .9, .3, 1) both;
    background: linear-gradient(180deg, #F6E3A1, #B8892B); }
  .dd i.ov { background: linear-gradient(180deg, #FF9F93, #D0675A) top / 100% calc(100% - var(--b)) no-repeat, linear-gradient(180deg, #F6E3A1, #B8892B); }
  .fd { width: 4px; height: 4px; border-radius: 50%; background: rgba(232, 194, 119, .25); }
  .dv { position: absolute; left: 50%; transform: translateX(-50%); font-size: 10.5px; font-weight: 600; color: #FF9F93; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .dv.tl { color: #F6E3A1; }
  .lim { position: absolute; left: 0; right: 0; border-top: 1.5px dashed rgba(244, 238, 221, .35); pointer-events: none; z-index: 1; }
  .lim span { position: absolute; right: 0; top: -17px; padding: 0 4px; font-size: 11px; color: #cfc8b3; background: #0d0c09; border-radius: 4px; }
  .ax2 { display: flex; gap: 4px; margin: 6px 0 2px; font-size: 10.5px; color: #7D7560; } .ax2 span { flex: 1; min-width: 0; text-align: center; } .ax2 .on { color: #F6E3A1; font-weight: 600; }
  .tri.q4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .ax { display: flex; justify-content: space-between; }

  .wk { flex: 1; display: grid; grid-template-columns: repeat(7, 1fr); gap: 12px; align-items: end; min-height: 170px; }
  .wk div { display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; }
  .wk i { width: 100%; max-width: 34px; border-radius: 9px 9px 4px 4px; background: linear-gradient(180deg, rgba(232, 194, 119, .55), rgba(140, 100, 30, .35)); transform-origin: bottom; animation: svGy .9s cubic-bezier(.2, .9, .3, 1) both; }
  .wk i.top { background: linear-gradient(180deg, #FFF6D6, #D9A93F); box-shadow: 0 0 18px rgba(232, 194, 119, .45); }
  .wk small { font-size: 11.5px; color: #9A917B; } .wk span { font-size: 12px; color: #9A917B; } .wk .on { color: #E8C277; font-weight: 700; }

  .ft { margin-top: auto; }
  .pay { display: flex; align-items: center; gap: 12px; padding: 8px 0; font-size: 13.5px; white-space: nowrap; }
  .pay + .pay { border-top: .5px solid rgba(232, 194, 119, .12); }
  .dt { width: 46px; height: 42px; border-radius: 12px; flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(232, 194, 119, .1); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .25); line-height: 1.05; }
  .dt b { font-size: 16px; color: #F6E3A1; } .dt small { font-size: 10.5px; color: #a99366; text-transform: uppercase; }
  .pay > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .pay em { font-style: normal; font-size: 12px; color: #9A917B; margin-left: 6px; }
  .pay > b { font-variant-numeric: tabular-nums; }
  .nt { display: flex; gap: 10px; padding: 9px 0; font-size: 13.5px; line-height: 1.35; color: #cfc8b3; }
  .nt + .nt { border-top: .5px solid rgba(232, 194, 119, .12); }
  .nt i { width: 8px; height: 8px; border-radius: 50%; margin-top: 5px; flex: none; }
  

  .mr { display: flex; align-items: center; gap: 12px; padding: 7px 0; font-size: 13.5px; white-space: nowrap; }
  .m { flex: 1; min-width: 0; }
  .m > div:first-child { display: flex; justify-content: space-between; gap: 8px; }
  .m > div:first-child span { overflow: hidden; text-overflow: ellipsis; }
  .m .bar { height: 5px; margin-top: 5px; }
  .m small { color: #9A917B; font-size: 12px; }
  .pd { flex: 1; min-height: 190px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 14px; align-items: end; }
  .pd div { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; min-width: 0; }
  .pd b { font-size: 12.5px; color: #cfc8b3; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .pd b.on { color: #F6E3A1; }
  .pd i { width: 100%; max-width: 44px; max-height: calc(100% - 44px); border-radius: 8px 8px 3px 3px; background: linear-gradient(180deg, rgba(232, 194, 119, .55), rgba(232, 194, 119, .15)); transform-origin: bottom; animation: svGy .9s cubic-bezier(.2, .9, .3, 1) both; }
  .pd i.on { background: linear-gradient(180deg, #F6E3A1, #B8892B); box-shadow: 0 0 18px rgba(232, 194, 119, .35); }
  .pd span { font-size: 12.5px; color: #9A917B; }

  .tips { display: flex; flex-direction: column; gap: 12px; background: radial-gradient(90% 120% at 0% 0%, rgba(232, 194, 119, .12), transparent 60%), linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .4), 0 18px 40px rgba(184, 134, 44, .1); }
  .tg { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(58px, 1fr); gap: 10px; }
  .tp { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 16px; font-size: 13.5px; line-height: 1.35; color: #F4EEDD; background: rgba(255, 255, 255, .035); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .16); animation: svRise .5s cubic-bezier(.2, .8, .2, 1) both; animation-delay: var(--d); }
  .tp > span:last-child { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .ti { width: 30px; height: 30px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 14px; font-weight: 800; color: #1a150d; background: linear-gradient(160deg, #F6E3A1, #B8862C); }
  .tp.bad { background: linear-gradient(100deg, rgba(255, 138, 126, .12), rgba(255, 138, 126, .03)); box-shadow: inset 0 0 0 .5px rgba(255, 138, 126, .35); }
  .tp.bad .ti { background: linear-gradient(160deg, #FFB3A8, #D9604F); box-shadow: 0 0 14px rgba(255, 138, 126, .45); }
  .tp.warn { background: linear-gradient(100deg, rgba(246, 201, 121, .11), rgba(246, 201, 121, .03)); box-shadow: inset 0 0 0 .5px rgba(246, 201, 121, .32); }
  .tp.warn .ti { background: linear-gradient(160deg, #FBE0A8, #E0913A); }
  .tp.good { background: linear-gradient(100deg, rgba(126, 208, 138, .11), rgba(126, 208, 138, .03)); box-shadow: inset 0 0 0 .5px rgba(126, 208, 138, .32); }
  .tp.good .ti { background: linear-gradient(160deg, #BFF0C6, #4DB86A); }
  .tp.bad .ti { animation: svGlow 2.4s ease-in-out infinite; }
  @keyframes svGlow { 50% { box-shadow: 0 0 22px rgba(255, 138, 126, .75); } }

  /* ноутбук: карточки по две в ряд, итог и выводы — во всю ширину */
  @media (max-width: 1279px) {
    .c3, .c4, .c6 { grid-column: span 6; }
    .c5, .c7, .hero, .tips, .l3 { grid-column: 1 / -1; }
    .big { font-size: 32px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .rise, .arc, .orb, .line, .area, .fade, .bar i, .pr i, .rc2 i, .dd i, .wk i, .pd i, .sp i, .hero::before, .hero::after, .au, .tp, .ti { animation: none; }
  }
</style>
