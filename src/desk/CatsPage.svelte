<script>
  import { _t, lang, namesFull } from '../lib/i18n.js';
  import NameFields from '../lib/NameFields.svelte';
  // «Категории» на компьютере: сверху пончик «с конвертом / из Cash» с плитками-фильтрами и сводкой,
  // слева таблица (золотая точка — обязательная), справа редактор выбранной категории с тратами за 6 месяцев
  import { onMount, onDestroy } from 'svelte';
  import Icon from '../lib/Icon.svelte';
  import CatsHead from '../lib/CatsHead.svelte';
  import { bg, closeCats, openCatOps } from '../lib/budget.svelte.js';
  import { loadBudgetCats, loadPlan, saveBudgetCat, countCatOps, deleteBudgetCat, monthKey } from '../lib/budget.js';
  import { loadReportData } from '../lib/analytics.js';
  import { loadRules } from '../lib/data.js';
  import { openRules } from '../lib/rules.svelte.js';
  import { pivot } from '../lib/books.js';
  import { ymStart, ymEnd, MON } from '../lib/report.js';
  import { refresh, peek } from '../lib/cache.svelte.js';
  import { layer } from '../lib/desktop.svelte.js';
  import { fmt, plural } from '../lib/format.js';
  import { envGroups } from '../lib/pockets.js';

  const ICONS = ['cart', 'eat', 'home', 'car', 'health', 'care', 'cloth', 'digital', 'film', 'family', 'gift', 'sofa', 'sport', 'study', 'bank', 'card', 'cash', 'wallet', 'coin', 'basket', 'chart', 'swap', 'pen', 'tag'];
  const MODES = ['Плавно', 'Разово', 'Частями'];
  const GRP = ['Аванс', 'Зарплата', 'Другое'];
  const now = new Date();
  const cur = now.getFullYear() * 12 + now.getMonth();
  const d = $derived(peek('bcats'));

  let tab = $state(0), only = $state(''), q = $state('');
  let sel = $state(null), draft = $state(null), snap = $state(''), busy = $state(false), err = $state(''), msg = $state('');
  let icons = $state(false), del = $state(null);
  let hist = $state.raw(null), rules = $state.raw(null), plan = $state({});

  const load = () => refresh('bcats', loadBudgetCats, true).catch((e) => (err = e.message || _t('Не удалось загрузить')));
  const off = layer(20, closeCats);
  onDestroy(off);
  onMount(async () => {
    load();
    loadPlan(monthKey(now.getFullYear(), now.getMonth())).then((r) => (plan = r.plan)).catch(() => {});
    loadRules().then((r) => { const m = new Map(); for (const x of r.list) if (x.catId) m.set(x.catId, (m.get(x.catId) || 0) + 1); rules = m; }).catch(() => (rules = new Map()));
    try {
      const raw = await loadReportData();
      const months = Array.from({ length: 6 }, (_, i) => { const v = cur - 6 + i; return { ym: v, label: MON[v % 12], from: ymStart(v), to: ymEnd(v) }; });
      const pe = pivot(raw, months, 'exp', 'cat'), pi = pivot(raw, months, 'inc', 'cat');
      hist = { months, fact: new Map([...pe.rows, ...pi.rows].map((r) => [r.key, r.values])) };
    } catch { hist = { none: true }; }
  });

  const envOf = (id) => d?.envs.find((e) => e.id === id);
  const exp = $derived((d?.cats ?? []).filter((c) => !c.income));
  const inc = $derived((d?.cats ?? []).filter((c) => c.income));
  const withE = $derived(exp.filter((c) => envOf(c.env)));
  const noE = $derived(exp.filter((c) => !envOf(c.env)));
  const six = (id) => (hist && !hist.none ? hist.fact.get(id) ?? hist.months.map(() => 0) : null);
  const avg = (id) => { const v = six(id); if (!v) return null; const l = v.filter((x) => x > 0); return l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0; };
  const rulesOf = (id) => rules?.get(id) ?? 0;
  const nRules = $derived(rules ? [...rules.values()].reduce((s, v) => s + v, 0) : null);
  const noPlan = $derived(exp.filter((c) => !(plan[c.id] > 0)).length);

  const list = $derived.by(() => {
    const s = q.trim().toLowerCase();
    // расходы идут кучками по конвертам: сначала категории каждого конверта, потом из Cash
    const byEnv = d ? (({ groups, none }) => [...groups.flatMap((g) => g.cats), ...none])(envGroups(exp, d.envs)) : exp;
    const base = tab ? inc : byEnv.filter((c) => !only || (only === 'env' ? envOf(c.env) : !envOf(c.env)));
    return s ? base.filter((c) => c.name.toLowerCase().includes(s)) : base;
  });
  const modeLine = (c) => (c.income ? _t('доход · {a}', { a: _t(c.grp).toLowerCase() }) : c.mode === 'Частями' ? _t('частями · {a} в месяц', { a: c.parts }) : _t(c.mode).toLowerCase());

  const key = () => JSON.stringify(draft);
  const dirty = $derived(!!draft && key() !== snap);
  function pick(c) {
    sel = c ? c.id : null; err = ''; msg = ''; icons = false; del = null;
    draft = c ? { ...c } : { id: 0, name: '', income: tab === 1, icon: 'tag', mand: false, mode: 'Плавно', parts: 4, env: null, grp: 'Другое' };
    draft.names = { ru: '', uk: '', en: '', ...(c?.names ?? {}), [lang]: c?.names?.[lang] || c?.name || '' };
    snap = c ? key() : '';
  }
  // первая категория списка выбрана сразу, чтобы редактор не был пустым
  $effect(() => { if (!draft && list.length) pick(list[0]); });
  async function save() {
    if (!draft?.names?.[lang]?.trim()) { err = _t('Впиши название'); return; }
    if (!draft.id && !namesFull(draft.names)) { err = _t('Заполните название на всех трёх языках'); return; }
    draft.name = draft.names[lang].trim();
    busy = true; err = '';
    try {
      const isNew = !draft.id, name = draft.name.trim();
      await saveBudgetCat(draft); await load();
      const c = isNew ? d?.cats.find((x) => x.name === name && x.income === draft.income) : d?.cats.find((x) => x.id === draft.id);
      if (c) pick(c); else snap = key();
      msg = _t('Сохранено ✓');
    } catch (e) { err = e.message || _t('Не удалось сохранить'); }
    busy = false;
  }
  async function askDel() { del = { n: await countCatOps(draft.id).catch(() => 0), to: '' }; }
  async function doDel() {
    if (!del?.to) return; busy = true;
    try { await deleteBudgetCat(draft.id, d.cats.find((x) => String(x.id) === String(del.to))?.id); draft = null; del = null; await load(); }
    catch (e) { err = e.message || _t('Не удалось удалить'); }
    busy = false;
  }
  const S = $derived(draft && draft.id ? six(draft.id) : null);
  const sMax = $derived(S ? Math.max(1, ...S) : 1);
  const mates = (envId) => (d?.cats ?? []).filter((x) => x.id !== draft?.id && x.env === envId).map((x) => x.name);
</script>

<section class="dp">
  <div class="dh">
    <div class="t"><button class="bk" onclick={closeCats}><span class="ch">‹</span>{_t('Бюджет')}</button><h1>{_t('Категории')}</h1><div class="sb">{_t('из каких денег платится каждая категория и как она тратится')}</div></div>
    <div class="sg">{#each [_t('Расходы · {a}', { a: exp.length }), _t('Доходы · {a}', { a: inc.length })] as n, i (i)}<button class:on={tab === i} onclick={() => { tab = i; only = ''; draft = null; }}>{n}</button>{/each}</div>
    <label class="srch"><Icon name="search" size={15} /><input bind:value={q} placeholder={_t('Найти категорию')} aria-label={_t('Найти категорию')} /></label>
    <button class="btn gold" onclick={() => pick(null)}><Icon name="plus" size={15} />{_t('Категория')}</button>
  </div>

  {#if d}
    {#if tab === 0}
      <div class="rise"><CatsHead nEnv={withE.length} nCash={noE.length} bind:only wide>
        <div class="kps">
          <div class="kp"><span>{_t('Обязательных')}</span><b>{exp.filter((c) => c.mand).length}</b></div>
          <div class="kp"><span>{_t('Доходов')}</span><b>{inc.length}</b></div>
          <div class="kp"><span>{_t('Без плана')}</span><b class="gd">{noPlan}</b></div>
          <div class="kp"><span>{_t('Правил')}</span><b>{nRules ?? '…'}</b></div>
        </div>
      </CatsHead></div>
    {/if}

    <div class="dg">
      <div class="lux c8 tb">
        <div class="ct th"><span>{_t('Категория')} {#if !tab}<em><i class="md"></i>{_t('обязательная')}</em>{/if}</span><span>{tab ? _t('Группа') : _t('Конверт')}</span><span class="r">{_t('В месяц')}</span><span class="r rl">{_t('Правил')}</span></div>
        {#each list as c (c.id)}
          {@const e = envOf(c.env)}
          {@const v = avg(c.id)}
          <button class="ct rw" class:sel={sel === c.id} onclick={() => pick(c)}>
            <span class="nm"><span class="ic"><Icon name={c.icon} size={16} /></span><span class="m"><b>{c.name}{#if c.mand}<i class="md"></i>{/if}</b><small>{modeLine(c)}</small></span></span>
            <span><span class="tag">{c.income ? _t(c.grp) : e ? '✉ ' + e.name : _t('₴ Из Cash')}</span>{#if e}<small class="pk">{_t('в кармашке')} {fmt(c.pocket ?? 0)} ₴</small>{/if}</span>
            <span class="r">{v == null ? '…' : v ? fmt(Math.round(v)) + ' ₴' : '—'}</span>
            <span class="r mu rl">{rules ? rulesOf(c.id) : '…'}</span>
          </button>
        {/each}
        {#if !list.length}<p class="msg">{q ? _t('Ничего не нашлось') : _t('Здесь пока пусто')}</p>{/if}
      </div>

      <div class="lux c4 ed">
        {#if draft}
          <div class="cap"><span class="dot"></span>{draft.id ? _t('Редактирование') : draft.income ? _t('Новая категория дохода') : _t('Новая категория расхода')}</div>
          <div class="nmr"><button class="ic big" title={_t('Иконка')} onclick={() => (icons = !icons)}><Icon name={draft.icon} size={20} /></button><div class="nmf"><NameFields bind:names={draft.names} placeholder={_t('Название')} oninput={() => (msg = '')} /></div></div>
          {#if icons}<div class="ig">{#each ICONS as i (i)}<button class:on={draft.icon === i} onclick={() => { draft.icon = i; icons = false; }}><Icon name={i} size={18} /></button>{/each}</div>{/if}
          {#if !draft.income}
            <div class="fr"><span>{_t('Обязательная')}</span><button class="tg" class:on={draft.mand} onclick={() => (draft.mand = !draft.mand)} aria-label={_t('Обязательная')}></button></div>
            <div class="fr"><span>{_t('Конверт')}</span>
              <select class="dd" aria-label={_t('Конверт')} value={draft.env ?? ''} onchange={(ev) => (draft.env = d.envs.find((x) => String(x.id) === ev.currentTarget.value)?.id ?? null)}>
                <option value="">₴ {_t('Без конверта · из Cash')}</option>
                {#each d.envs as e (e.id)}<option value={e.id}>✉ {e.name}{mates(e.id).length ? _t(' (вместе с {a})', { a: mates(e.id).join(', ') }) : ''}</option>{/each}
              </select></div>
            <div class="blk"><div class="lb">{_t('Как тратится')}</div><div class="chips">{#each MODES as m (m)}<button class="chip" class:on={draft.mode === m} onclick={() => (draft.mode = m)}>{m}</button>{/each}</div>
              {#if draft.mode === 'Частями'}<div class="st"><span>{_t('Частей в месяц')}</span><button onclick={() => (draft.parts = Math.max(2, draft.parts - 1))}>−</button><b>{draft.parts}</b><button onclick={() => (draft.parts = Math.min(8, draft.parts + 1))}>+</button></div>{/if}</div>
          {:else}
            <div class="blk"><div class="lb">{_t('Группа дохода')}</div><div class="chips">{#each GRP as g (g)}<button class="chip" class:on={draft.grp === g} onclick={() => (draft.grp = g)}>{g}</button>{/each}</div></div>
          {/if}
          {#if draft.id}
            <div class="blk"><div class="sb">{_t('6 мес. · в среднем')} {avg(draft.id) == null ? '…' : fmt(Math.round(avg(draft.id))) + ' ₴'}</div>
              {#if S}<div class="mb">{#each S as v, i (i)}<div title="{fmt(Math.round(v))} ₴"><i style:height="{Math.max(3, (v / sMax) * 100)}%" style:animation-delay="{i * 50}ms"></i><span>{hist.months[i].label}</span></div>{/each}</div>{/if}
            </div>
            <div class="two"><button class="btn" onclick={() => openCatOps(draft, bg.ym)}>{_t('Операции')}</button><button class="btn" onclick={openRules}>{_t('Правил')}: {rules ? rulesOf(draft.id) : '…'}</button></div>
          {/if}
          {#if err}<p class="er">{err}</p>{/if}
          <button class="btn gold sv" disabled={busy || !dirty} onclick={save}>{busy ? _t('Сохраняю…') : msg && !dirty ? msg : draft.id ? _t('Сохранить') : _t('Создать категорию')}</button>
          {#if draft.id}
            {#if del}
              <div class="del"><div class="sb">{del.n ? _t('{a} {b} и правила перейдут в:', { a: del.n, b: plural(del.n, _t('операция'), _t('операции'), _t('операций')) }) : _t('Операции и правила перейдут в:')}</div>
                <select class="dd" bind:value={del.to} aria-label={_t('Перенести в категорию')}><option value="">{_t('Выбери категорию')}</option>{#each d.cats.filter((x) => x.id !== draft.id && x.income === draft.income) as x (x.id)}<option value={x.id}>{x.name}</option>{/each}</select>
                <div class="two"><button class="btn" onclick={() => (del = null)}>{_t('Отмена')}</button><button class="btn dng" disabled={!del.to || busy} onclick={doDel}>{_t('Удалить')}</button></div></div>
            {:else}<button class="lnk" onclick={askDel}>{_t('Удалить категорию…')}</button>{/if}
          {/if}
        {:else}<p class="msg">{_t('Выбери категорию в таблице')}</p>{/if}
      </div>
    </div>
    <p class="sb nt">{_t('Конверт показывает, из каких денег платится категория: с конвертом копят заранее, без конверта платят сразу из Cash. «В месяц» — средние траты за 6 месяцев, когда они были.')}</p>
  {:else}<p class="msg">{err || _t('Загружаю категории…')}</p>{/if}
</section>

<style>
  .c8 { grid-column: span 8; min-width: 0; align-self: start; } .c4 { grid-column: span 4; min-width: 0; align-self: start; }
  .srch { display: flex; align-items: center; gap: 7px; width: 230px; height: 38px; padding: 0 12px; border-radius: 19px; background: rgba(118, 118, 128, .24); color: #9A917B; }
  .srch input { flex: 1; min-width: 0; border: 0; background: none; outline: none; color: #F4EEDD; font: inherit; font-size: 14px; }
  .kps { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; flex: 1 1 300px; min-width: 0; }
  .kp { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 12px 14px; border-radius: 18px; background: rgba(255, 255, 255, .035); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .14); }
  .kp > span { font-size: 12px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kp b { font-size: 22px; font-weight: 700; line-height: 1.1; white-space: nowrap; }
  .tb { padding: 6px 0 10px; }
  .ct { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) 110px 70px; align-items: center; gap: 10px; width: 100%; padding: 0 18px; min-height: 54px; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; }
  .ct > * { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ct .r { text-align: right; }
  .th { min-height: 40px; font-size: 11.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #7D7560; }
  .th em { font-style: normal; text-transform: none; letter-spacing: 0; font-weight: 500; margin-left: 8px; }
  .rw { border-top: .5px solid rgba(255, 255, 255, .07); transition: background .15s; }
  .rw:hover { background: rgba(232, 194, 119, .04); }
  .rw.sel { background: rgba(232, 194, 119, .1); box-shadow: inset 3px 0 0 #E8C277; }
  .md { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin: 0 6px 1px; vertical-align: middle; background: #E8C277; box-shadow: 0 0 6px rgba(232, 194, 119, .8); }
  .nm { display: flex; align-items: center; gap: 12px; }
  .m { min-width: 0; display: block; } .m b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  .m small { display: block; font-size: 12px; color: #9A917B; margin-top: 2px; }
  .ct .tag { display: inline-block; vertical-align: middle; }
  .ct .pk { display: block; margin-top: 3px; font-size: 11px; color: var(--muted, #a99366); font-variant-numeric: tabular-nums; }
  .ed { display: flex; flex-direction: column; position: sticky; top: 12px; }
  .cap { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #a99366; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: #E8C277; box-shadow: 0 0 8px #E8C277; }
  .nmr { display: flex; align-items: flex-start; gap: 12px; margin: 12px 0 6px; }
  .nmf { flex: 1; min-width: 0; }
  .ic.big { width: 44px; height: 44px; border-radius: 14px; transition: box-shadow .15s; } .ic.big:hover { box-shadow: inset 0 0 0 1px #E8C277; }
  .inp { flex: 1; min-width: 0; height: 40px; padding: 0 12px; border-radius: 12px; border: 0; outline: none; background: rgba(118, 118, 128, .24); color: #F4EEDD; font: inherit; font-size: 16px; font-weight: 600; }
  .inp:focus { box-shadow: 0 0 0 1.5px #E8C277; }
  .ig { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; padding: 6px 0; }
  .ig button { aspect-ratio: 1; border-radius: 10px; display: grid; place-items: center; color: #cfc8b3; }
  .ig button:hover { background: rgba(232, 194, 119, .08); } .ig button.on { background: rgba(232, 194, 119, .2); color: #F6E3A1; }
  .fr { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 0; font-size: 14px; color: #cfc8b3; border-top: .5px solid rgba(232, 194, 119, .14); }
  .dd { min-width: 0; max-width: 64%; height: 34px; padding: 0 10px; border-radius: 10px; border: 0; outline: none; background: rgba(118, 118, 128, .24); color: #F4EEDD; font: inherit; font-size: 13.5px; }
  .del .dd { max-width: 100%; width: 100%; }
  .tg { position: relative; width: 51px; height: 31px; border-radius: 16px; flex: none; background: rgba(120, 120, 128, .32); transition: background .25s; }
  .tg::after { content: ""; position: absolute; top: 2px; left: 2px; width: 27px; height: 27px; border-radius: 50%; background: #fff; box-shadow: 0 3px 8px rgba(0, 0, 0, .2); transition: transform .25s cubic-bezier(.3, 1.3, .5, 1); }
  .tg.on { background: linear-gradient(160deg, #EBC77A, #B8862C); } .tg.on::after { transform: translateX(20px); }
  .blk { padding: 12px 0; border-top: .5px solid rgba(232, 194, 119, .14); }
  .lb { font-size: 14px; color: #cfc8b3; margin-bottom: 9px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { height: 32px; padding: 0 14px; border-radius: 16px; font-size: 13px; white-space: nowrap; background: rgba(255, 255, 255, .07); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .22); color: #cfc8b3; }
  .chip.on { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; font-weight: 700; box-shadow: none; }
  .st { display: flex; align-items: center; gap: 10px; margin-top: 10px; font-size: 13.5px; color: #cfc8b3; }
  .st span { flex: 1; } .st button { width: 30px; height: 30px; border-radius: 10px; background: rgba(255, 255, 255, .07); font-size: 17px; } .st b { min-width: 18px; text-align: center; }
  .mb { display: flex; align-items: flex-end; gap: 8px; height: 84px; margin-top: 8px; }
  .mb > div { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
  .mb i { width: 100%; max-width: 26px; border-radius: 6px 6px 3px 3px; background: linear-gradient(180deg, #F6E3A1, #B8862C); transform-origin: bottom; animation: grow .8s cubic-bezier(.2, .9, .3, 1) both; }
  .mb span { font-size: 11px; color: #9A917B; }
  @keyframes grow { from { transform: scaleY(0); } }
  .two { display: flex; gap: 8px; margin-top: 12px; } .two .btn { flex: 1; }
  .sv { height: 44px; margin-top: 10px; }
  .lnk { margin-top: 12px; font-size: 13px; color: #FF8A7E; align-self: center; }
  .del { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; } .del .two { margin-top: 0; }
  .dng { color: #FF8A7E; }
  .nt { margin: 0 6px; }
  @media (max-width: 1279px) {
    .c8 { grid-column: span 7; } .c4 { grid-column: span 5; }
    .srch { width: 180px; }
    .ct { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 88px; padding: 0 14px; font-size: 13px; }
    .rl { display: none; }
    .kps { flex-basis: 100%; grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .th em { display: none; }
  }
</style>
