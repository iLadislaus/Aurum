<script>
  import { _t, MONTHS, MONTHS_SHORT } from '../lib/i18n.js';
  // «Разложить деньги» на компьютере: всё на одной странице — пончик свободных денег выбранного источника,
  // месяц по источникам и прошлые раскладки с отменой, «Сейчас уйдёт» и таблица категорий с полем суммы.
  // Считается только то, что разложено этой функцией в текущем месяце; накопления в конвертах не учитываются
  import { onMount, onDestroy } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import { closeDist } from '../lib/budget.svelte.js';
  import { loadBudgetCats, loadPlan, loadDist, loadCashIn, formDist, undoDist, monthKey, isCorr } from '../lib/budget.js';
  import { refresh, peek } from '../lib/cache.svelte.js';
  import { prefetchAll } from '../lib/prefetch.js';
  import { layer } from '../lib/desktop.svelte.js';
  import { fmt, plural } from '../lib/format.js';

  const MON = MONTHS;
  const SHORT = MONTHS_SHORT;
  const now = new Date();
  const month = monthKey(now.getFullYear(), now.getMonth());
  const label = `${MON[now.getMonth()]} ${now.getFullYear()}`;
  const TABS = ['Аванс', 'Зарплата', 'Другое'], WORD = ['аванса', 'зарплаты', 'другого'];
  const PAL = ['#F6E3A1', '#B8862C', '#E8C277', '#9C7420', '#D9B24C', '#C99A3C', '#8A6212'];

  let t = $state(0), busy = $state(false), err = $state(''), ask = $state(false), okMsg = $state('');
  let plan = $state({}), got = $state({}), xfer = $state(0), dist = $state(null);
  let A = $state({}), txt = $state({});
  const d = $derived(peek('bcats'));

  async function load() {
    try {
      await refresh('bcats', loadBudgetCats, true);
      const [p, ds] = await Promise.all([loadPlan(month), loadDist(month)]);
      const ci = await loadCashIn(month, ds.cash);
      plan = p.plan; got = ci.got; xfer = ci.xfer; dist = ds;
    } catch (e) { err = e.message || _t('Не удалось загрузить'); }
  }
  const off = layer(20, closeDist);
  onDestroy(off);
  onMount(load);

  const envOf = (id) => d?.envs.find((e) => e.id === id);
  const idx = (c) => (c.grp === 'Аванс' ? 0 : c.grp === 'Зарплата' ? 1 : 2);
  const gotT = $derived([0, 1, 2].map((k) => (d?.cats ?? []).filter((c) => c.income && !isCorr(c.name) && idx(c) === k).reduce((s, c) => s + (got[c.id] || 0), 0) + (k === 2 ? xfer : 0)));
  const doneT = $derived([0, 1, 2].map((k) => dist?.done[k] ?? 0));
  const freeT = $derived([0, 1, 2].map((k) => Math.max(0, gotT[k] - doneT[k])));
  const doneOf = (id) => (dist?.rows[id] || [0, 0, 0]).reduce((s, v) => s + v, 0);
  const R = $derived((d?.cats ?? []).filter((c) => !c.income && (plan[c.id] || 0) > 0).map((c) => ({ c, plan: plan[c.id] || 0, done: doneOf(c.id) })));
  const a = (id, k) => A[id]?.[k] || 0;
  const tot = (id) => (A[id] || [0, 0, 0]).reduce((s, v) => s + v, 0);
  const used = (k) => R.reduce((s, r) => s + a(r.c.id, k), 0);
  const rem = $derived(freeT[t] - used(t));
  const mine = (r) => r.done + tot(r.c.id);
  const needAll = $derived(R.reduce((s, r) => s + Math.max(0, r.plan - mine(r)), 0));
  const allSum = $derived(R.reduce((s, r) => s + tot(r.c.id), 0));
  const over = $derived([0, 1, 2].some((k) => used(k) > freeT[k]));

  // пончик: какая часть пришедшего по источнику уже разложена (с учётом введённого сейчас)
  const ring = $derived.by(() => {
    const g = gotT[t], dn = doneT[t] + used(t), base = Math.max(g, dn, 1), L = (dn / base) * 100, G = 1.6;
    return L > 0 ? [{ c: rem < 0 ? '#FF8A7E' : '#F6E3A1', da: `${Math.max(0.01, L - G)} ${100 - L + G}`, off: -G / 2 }] : [];
  });
  const status = $derived(gotT[t] <= 0 ? _t('{a}: в этом месяце на Банк ещё ничего не пришло', { a: _t(TABS[t]) }) : rem < 0 ? _t('Не хватает {a} ₴, уменьши суммы', { a: fmt(-rem) }) : rem === 0 ? _t('{a}: всё разложено ✓', { a: _t(TABS[t]) }) : _t('{a}: свободно для раскладки {b} ₴', { a: TABS[t], b: fmt(rem) }));

  const srcs = $derived(TABS.map((n, k) => { const dn = doneT[k] + used(k), p = gotT[k] ? Math.min(100, Math.round((dn / gotT[k]) * 100)) : 0; return { n: _t(n), p, t: gotT[k] ? _t('{a} из {b} ₴', { a: fmt(dn), b: fmt(gotT[k]) }) : _t('не приходило') }; }));
  const catName = (id) => d?.cats.find((c) => c.id === id)?.name ?? '—';
  const batches = $derived([...(dist?.batches ?? [])].reverse().map((b) => {
    const s = [0, 1, 2].map((k) => b.items.reduce((x, i) => x + (i.a[k] || 0), 0));
    const dt = new Date(b.ts);
    return { b, sum: s[0] + s[1] + s[2], tab: TABS.filter((_, k) => s[k] > 0).map((x) => _t(x)).join(' + ') || '—', when: `${dt.getDate()} ${SHORT[dt.getMonth()]}, ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`, list: b.items.map((i) => catName(i.cat)).join(', ') };
  }));

  const items = $derived(R.map((r) => ({ cat: r.c.id, env: r.c.env, name: r.c.name, a: A[r.c.id] || [0, 0, 0] })).filter((i) => i.a.some((v) => v > 0)));
  const alloc = $derived([...R.map((r, i) => ({ f: tot(r.c.id), c: PAL[i % PAL.length], n: r.c.name })).filter((x) => x.f > 0), ...(rem > 0 ? [{ f: rem, c: 'rgba(232,194,119,.15)', n: _t('свободно') }] : [])]);
  const moved = $derived(items.filter((i) => envOf(i.env)));
  const stay = $derived(items.filter((i) => !envOf(i.env)));
  const sumOf = (l) => l.reduce((s, i) => s + i.a.reduce((x, v) => x + v, 0), 0);
  const nT = (n) => _t('{a} {b}', { a: n, b: plural(n, 'перевод', 'перевода', 'переводов') });

  const num = (v) => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;
  function ed(id, v) { const arr = [...(A[id] || [0, 0, 0])]; arr[t] = num(v); A[id] = arr; ask = false; okMsg = ''; }
  const blur = (id) => { txt[id + ':' + t] = a(id, t) ? fmt(a(id, t)) : ''; };
  const shown = (id) => txt[id + ':' + t] ?? (a(id, t) ? fmt(a(id, t)) : '');
  function autoFill() {
    let r = freeT[t] - used(t);
    const ord = [...R].sort((x, y) => Number(y.c.mand) - Number(x.c.mand));
    for (const row of ord) {
      const need = Math.max(0, row.plan - mine(row)), put = Math.min(need, Math.max(0, r));
      if (put > 0) { const arr = [...(A[row.c.id] || [0, 0, 0])]; arr[t] += put; A[row.c.id] = arr; r -= put; delete txt[row.c.id + ':' + t]; }
    }
    ask = false; okMsg = '';
  }
  async function make() {
    busy = true; err = '';
    try {
      const n = moved.length, s = allSum;
      await formDist(month, label, dist.cash, items.map((i) => ({ ...i, env: envOf(i.env) ? i.env : null })));
      A = {}; txt = {}; ask = false; okMsg = _t('Готово: {a} на {b} ₴. Отменить можно в списке раскладок.', { a: nT(n), b: fmt(s) });
      await load(); prefetchAll(true);
    } catch (e) { err = e.message || _t('Не удалось создать переводы'); }
    busy = false;
  }
  async function undo(b) {
    busy = true; err = '';
    try { await undoDist(month, b); okMsg = ''; await load(); prefetchAll(true); }
    catch (e) { err = e.message || _t('Не удалось отменить'); }
    busy = false;
  }
  const groups = $derived([[_t('Обязательные'), R.filter((r) => r.c.mand)], [_t('Необязательные'), R.filter((r) => !r.c.mand)]].filter(([, l]) => l.length));
  const gs = (l, k) => l.reduce((s, r) => s + (k === 'plan' ? r.plan : k === 'done' ? mine(r) : Math.max(0, r.plan - mine(r))), 0);
</script>

<section class="dp">
  <div class="dh">
    <div class="t"><button class="bk" onclick={closeDist}><span class="ch">‹</span>{_t('Бюджет')}</button><h1>{_t('Разложить деньги')}</h1><div class="sb">{label} · {_t('из Банка в конверты · считается только раскладка этого месяца')}</div></div>
    <div class="sg">{#each TABS as n, k (n)}<button class:on={k === t} onclick={() => { t = k; ask = false; }}>{_t(n)}<span class="fr">· {fmt(freeT[k])} ₴</span></button>{/each}</div>
  </div>
  {#if err}<p class="er">{err}</p>{/if}

  <div class="dg">
    <div class="hero c5 rise">
      <i class="au"></i>
      <div class="hz">
        <div class="dn" class:bad={rem < 0}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="57" fill="none" stroke="rgba(232,194,119,.2)" stroke-width=".6" stroke-dasharray="1 3" />
            <circle cx="60" cy="60" r="45" fill="none" stroke="rgba(232,194,119,.12)" stroke-width="11" />
            <g transform="rotate(-90 60 60)">{#each ring as r (r.c)}<circle class="arc" cx="60" cy="60" r="45" fill="none" pathLength="100" stroke-width="11" stroke-linecap="round" stroke={r.c} stroke-dasharray={r.da} stroke-dashoffset={r.off} />{/each}</g>
          </svg>
          <div class="orb"><i></i></div><div class="orb b"><i></i></div>
          <div class="ct"><small>{rem < 0 ? _t('лишнее') : _t('свободно')}</small><b>{rem < 0 ? '−' : ''}{fmt(Math.abs(rem))} <em>₴</em></b></div>
        </div>
        <div class="kvs">
          <div class="cap"><span class="dot"></span>{_t(TABS[t])} · {MON[now.getMonth()]}</div>
          <div class="kv"><i style="background:#E8C277"></i><span>{_t('Пришло на Банк')}</span><b>{fmt(gotT[t])} ₴</b></div>
          <div class="kv ln"><i style="background:#F6E3A1"></i><span>{_t('Разложено')}</span><b>{fmt(doneT[t] + used(t))} ₴</b></div>
          <div class="kv ln"><i style="background:rgba(232,194,119,.3)"></i><span>{_t('Ещё по плану')}</span><b>{fmt(needAll)} ₴</b></div>
        </div>
      </div>
      <div class="stt">{status}</div>
    </div>

    <div class="lux c4 rise col">
      <h2>{MON[now.getMonth()][0].toUpperCase() + MON[now.getMonth()].slice(1)} {_t('по источникам')}</h2>
      {#each srcs as x (x.n)}<div class="src"><span class="n">{x.n}</span><span class="bar"><i class:ok={x.p >= 100} style:width="{x.p}%"></i></span><span class="v">{x.t}</span></div>{/each}
      <div class="bh">{_t('Раскладки')} · {batches.length}</div>
      {#if batches.length}
        <div class="bl">{#each batches as x (x.b.id)}<div class="bt"><span class="tag">{x.tab}</span><div class="bm"><b>{fmt(x.sum)} ₴</b><small>{x.when}</small><small class="ls">{x.list}</small></div><button class="un" disabled={busy} onclick={() => undo(x.b)}>{_t('Отменить')}</button></div>{/each}</div>
      {:else}<p class="sb">{_t('В этом месяце ещё не раскладывали')}</p>{/if}
    </div>

    <div class="lux c3 rise col now">
      <h2>{_t('Сейчас уйдёт')}</h2>
      <div class="al">{#each alloc as x, i (i)}<i title={x.n} style:flex={x.f} style:background={x.c}></i>{/each}</div>
      <div class="big">{fmt(allSum)}<small>₴</small></div>
      <div class="sb">{items.length ? (moved.length ? _t('{a} из Банка в конверты', { a: nT(moved.length) }) : _t('остаётся в Банке')) + (stay.length && moved.length ? ' · ' + fmt(sumOf(stay)) + ' ₴ ' + _t('остаётся в Банке') : '') : _t('впиши суммы в таблице или заполни по плану')}</div>
      {#if okMsg}<div class="ok">{okMsg}</div>{/if}
      <div class="acts">
        <button class="btn" disabled={!dist || freeT[t] <= 0} onclick={autoFill}><Icon name="chart" size={15} />{_t('Заполнить по плану')}</button>
        {#if ask}
          <button class="btn gold" disabled={busy} onclick={make}>{busy ? _t('Создаю…') : (moved.length ? _t('Создать {a}', { a: nT(moved.length) }) : _t('Подтвердить'))}</button>
          <button class="btn" disabled={busy} onclick={() => (ask = false)}>{_t('Не сейчас')}</button>
        {:else}
          <button class="btn gold" disabled={allSum <= 0 || over || !dist} onclick={() => (ask = true)}>{_t('Сформировать')}</button>
        {/if}
      </div>
    </div>
  </div>

  {#if d && dist}
    <div class="lux tb">
      <div class="dt th"><span>{_t('Категория')}</span><span>{_t('План')}</span><span>{_t('Разложено')}</span><span>{_t('Осталось')}</span><span class="pc">{_t('Закрыто')}</span><span>{_t('Из')} {WORD[t]}</span></div>
      {#each groups as [h, l] (h)}
        <div class="dt gh"><span>{h}</span><span>{fmt(gs(l, 'plan'))}</span><span>{fmt(gs(l, 'done'))}</span><span>{fmt(gs(l, 'left'))}</span><span class="pc"></span><span></span></div>
        {#each l as r (r.c.id)}
          {@const m = mine(r)}
          {@const left = r.plan - m}
          {@const p = Math.min(100, Math.round((m / r.plan) * 100))}
          {@const e = envOf(r.c.env)}
          <div class="dt rw">
            <div class="nm"><div class="ic"><Icon name={r.c.icon} size={16} /></div><div class="m"><b>{r.c.name}</b><small>{e ? '✉ ' + e.name : _t('Остаётся в Банке')}</small></div></div>
            <span class="mu">{fmt(r.plan)}</span><span>{fmt(m)}</span><span class={left <= 0 ? 'pos' : 'gd'}>{left <= 0 ? _t('готово ✓') : fmt(left)}</span>
            <span class="pr pc"><span class="bar"><i class:ok={p >= 100} style:width="{p}%"></i></span><small class="mu">{p}%</small></span>
            <span><input class="am" inputmode="numeric" placeholder="0" value={shown(r.c.id)} oninput={(ev) => ed(r.c.id, ev.currentTarget.value)} onfocus={(ev) => ev.currentTarget.select()} onblur={() => blur(r.c.id)} aria-label={_t('Сумма {a}', { a: r.c.name })} /></span>
          </div>
        {/each}
      {/each}
      {#if !groups.length}<p class="msg">{_t('Нет категорий с планом на этот месяц. Задай план в «Категориях».')}</p>{/if}
    </div>
    <p class="sb nt">{_t('Накопления в конвертах план не закрывают. Категории без конверта остаются в Банке: сумма для них только подтверждается, перевод не создаётся.')}</p>
  {:else if !err}<p class="msg">{_t('Загружаю…')}</p>{/if}
</section>

<style>
  .c5 { grid-column: span 5; } .c4 { grid-column: span 4; } .c3 { grid-column: span 3; }
  .col { display: flex; flex-direction: column; gap: 10px; }
  .sg .fr { margin-left: 5px; font-weight: 400; opacity: .75; }
  .hero { position: relative; overflow: hidden; border-radius: 26px; padding: 20px; color: #F4EEDD; background: radial-gradient(120% 140% at 85% 0%, #2b2310, #101010 62%); box-shadow: 0 0 0 .5px rgba(232, 194, 119, .45), 0 14px 30px -16px rgba(232, 194, 119, .4), inset 0 1px 0 rgba(255, 232, 160, .35); display: flex; flex-direction: column; justify-content: center; }
  .au { position: absolute; right: -40px; top: -60px; width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .26), rgba(244, 190, 90, 0) 66%); pointer-events: none; }
  .hz { position: relative; display: flex; align-items: center; gap: 20px; }
  .dn { position: relative; flex: none; width: 160px; height: 160px; }
  .dn svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .arc { transition: stroke-dasharray .7s cubic-bezier(.2, .8, .2, 1), stroke-dashoffset .7s cubic-bezier(.2, .8, .2, 1); }
  .orb { position: absolute; inset: 0; animation: spin 9s linear infinite; pointer-events: none; }
  .orb i { position: absolute; left: 50%; top: -1px; width: 7px; height: 7px; margin-left: -3.5px; border-radius: 50%; background: #FFF6D6; box-shadow: 0 0 10px 3px rgba(246, 227, 161, .8); }
  .orb.b { inset: 14px; animation-duration: 14s; animation-direction: reverse; }
  .orb.b i { width: 5px; height: 5px; margin-left: -2.5px; background: #E8C277; box-shadow: 0 0 8px 2px rgba(232, 194, 119, .7); }
  @keyframes spin { to { transform: rotate(360deg); } }
  .ct { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .ct small { font-size: 12px; color: #a99366; } .ct b { font-size: 20px; font-weight: 700; margin-top: 2px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .ct em { font-style: normal; font-size: 13px; color: #E8C277; }
  .dn.bad .ct b { color: #FF8A7E; }
  .kvs { flex: 1; min-width: 0; }
  .cap { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #a99366; margin-bottom: 2px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: #E8C277; box-shadow: 0 0 8px #E8C277; }
  .kv { display: flex; align-items: center; gap: 9px; padding: 9px 0; font-size: 14px; white-space: nowrap; }
  .kv.ln { border-top: .5px solid rgba(232, 194, 119, .14); }
  .kv i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .kv span { flex: 1; min-width: 0; color: #cfc8b3; overflow: hidden; text-overflow: ellipsis; } .kv b { font-size: 15px; font-variant-numeric: tabular-nums; }
  .stt { position: relative; margin-top: 10px; padding-top: 10px; border-top: .5px solid rgba(232, 194, 119, .2); font-size: 13px; color: #cfc8b3; }
  .src { display: flex; align-items: center; gap: 12px; font-size: 13.5px; }
  .src .n { width: 74px; flex: none; color: #cfc8b3; } .src .bar { flex: 1; } .src .v { flex: none; font-size: 12.5px; color: #9A917B; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .bh { margin-top: 6px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9A917B; }
  .bl { display: flex; flex-direction: column; max-height: 232px; overflow: auto; }
  .bt { display: flex; align-items: center; gap: 12px; padding: 10px 0; font-size: 13.5px; }
  .bt + .bt { border-top: .5px solid rgba(232, 194, 119, .14); }
  .bm { flex: 1; min-width: 0; } .bm b { font-weight: 600; } .bm small { display: block; font-size: 12px; color: #9A917B; }
  .bm .ls { color: #cfc8b3; }
  .un { flex: none; height: 30px; padding: 0 12px; border-radius: 15px; background: rgba(255, 255, 255, .07); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .25); color: #cfc8b3; font-size: 12.5px; }
  .un:hover { color: #FF8A7E; box-shadow: inset 0 0 0 1px rgba(255, 138, 126, .5); }
  .al { display: flex; gap: 3px; height: 12px; border-radius: 99px; overflow: hidden; background: rgba(232, 194, 119, .1); }
  .al i { min-width: 3px; transition: flex .5s; }
  .big { font-size: 34px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; } .big small { font-size: 16px; color: #E8C277; margin-left: 4px; }
  .ok { font-size: 13px; color: #7ED08A; }
  .acts { margin-top: auto; display: flex; flex-direction: column; gap: 8px; } .acts .btn { height: 42px; }
  .tb { padding: 6px 0 10px; }
  .dt { display: grid; grid-template-columns: minmax(0, 1fr) repeat(3, 130px) 170px 150px; align-items: center; gap: 10px; padding: 0 18px; min-height: 56px; font-size: 14px; font-variant-numeric: tabular-nums; }
  .dt > * { min-width: 0; text-align: right; white-space: nowrap; }
  .dt > :first-child { text-align: left; }
  .th { min-height: 40px; font-size: 11.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #7D7560; }
  .th > * { overflow: hidden; text-overflow: ellipsis; }
  .rw { border-top: .5px solid rgba(255, 255, 255, .07); } .rw:hover { background: rgba(232, 194, 119, .04); }
  .gh { min-height: 42px; font-size: 13px; font-weight: 700; color: #E8C277; text-transform: uppercase; letter-spacing: .04em; border-top: 1px solid rgba(232, 194, 119, .25); }
  .nm { display: flex; align-items: center; gap: 12px; }
  .m { min-width: 0; } .m b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  .m small { display: block; font-size: 12px; color: #7D7560; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; }
  .pr { display: flex; align-items: center; gap: 8px; justify-content: flex-end; } .pr .bar { flex: 1; max-width: 110px; } .pr small { width: 38px; }
  .nt { margin: 0 6px; }
  @media (max-width: 1279px) {
    .c5 { grid-column: span 7; } .c4 { grid-column: span 5; } .c3 { grid-column: 1 / -1; }
    .dn { margin-left: -4px; } .hz { gap: 16px; }
    .now .acts { flex-direction: row; } .now .acts .btn { flex: 1; }
    .dn { width: 140px; height: 140px; }
    .dt { grid-template-columns: minmax(0, 1fr) repeat(3, 92px) 124px; gap: 8px; padding: 0 14px; font-size: 13px; }
    .pc, .lg { display: none; }
    .dt .am { width: 116px; }
  }
  @media (prefers-reduced-motion: reduce) { .orb { animation: none; } }
</style>
