<script>
  import { _t } from '../lib/i18n.js';
  // «По категориям» на компьютере: конструктор сводной. Строки в один или два уровня (например категория › магазин),
  // столбцы, значение, порядок, итоги и фильтры. Настройки можно сохранить в «Мои отчёты», таблица уходит в Excel как на экране
  import Icon from '../lib/Icon.svelte';
  import OpAvatar from '../lib/OpAvatar.svelte';
  import { cube, WHATS, DIMS, COLS, VALS, TOTALS, DEF, KEY, readCfg, titleOf } from '../lib/cube.js';
  import { fmt, plural } from '../lib/format.js';

  let { raw, period, months, open } = $props();

  const COL = ['#F2D27F', '#D9A542', '#B8862C', '#8F6A22', '#E9A07A', '#7FC29B', '#6E6A5E'];
  const BUILT = [
    { name: _t('Категории › магазины'), cfg: { rows: ['cat', 'shop'] } },
    { name: _t('Конверты › категории'), cfg: { rows: ['env', 'cat'] } },
    { name: _t('Счета › категории'), cfg: { rows: ['acc', 'cat'] } },
    { name: _t('По дням недели'), cfg: { rows: ['cat'], cols: 'wd' } },
    { name: _t('Средний чек'), cfg: { rows: ['cat'], val: 'avg' } },
    { name: _t('Обязательные и нет'), cfg: { rows: ['mand', 'cat'] } },
  ].map((p) => ({ ...p, cfg: { ...DEF, ...p.cfg, f: { ...DEF.f } } }));
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const saved = readCfg();

  let cfg = $state(saved.cur);
  let mine = $state(saved.mine);
  let naming = $state(null), edit = $state(''), q = $state('');
  $effect(() => { const s = JSON.stringify({ cur: cfg, mine }); try { localStorage.setItem(KEY, s); } catch { /* приватный режим */ } });

  const C = $derived(raw ? cube(raw, period, months, cfg) : null);
  const two = $derived(cfg.rows.length > 1);
  const nm = (list, k) => list.find((x) => x[0] === k)?.[1] ?? '';
  const showTot = $derived(cfg.totals !== 'none' && cfg.cols !== 'none');
  const showShare = $derived(cfg.totals !== 'none' && cfg.val !== 'share');

  // раскрытые строки первого уровня: при смене строк раскрываем две самые крупные
  let opened = $state(new Set());
  let lastRows = '';
  $effect(() => { const k = cfg.rows.join('>') + cfg.what; if (C && k !== lastRows) { lastRows = k; opened = new Set(C.rows.slice(0, 2).map((r) => r.key)); } });
  const toggle = (k) => { const s = new Set(opened); s.has(k) ? s.delete(k) : s.add(k); opened = s; };
  const allOpen = $derived(C ? C.rows.length > 0 && C.rows.every((r) => opened.has(r.key)) : false);

  const sign = (v) => (cfg.what === 'all' && v < 0 ? '−' : cfg.what === 'all' && v > 0 ? '+' : '');
  const show = (v) => (!v ? '–' : cfg.val === 'cnt' ? String(v) : cfg.val === 'share' ? `${String(Math.abs(v)).replace('.', ',')}%` : sign(v) + fmt(Math.abs(v), 0));
  const heatBg = (v) => (cfg.heat && C?.max > 0 && v ? `rgba(226, 178, 80, ${(0.07 + 0.5 * (Math.abs(v) / C.max)).toFixed(3)})` : 'transparent');
  const KIDS = { cat: [_t('категория'), _t('категории'), _t('категорий')], shop: [_t('магазин'), _t('магазина'), _t('магазинов')], acc: [_t('счёт'), _t('счёта'), _t('счетов')], mand: [_t('группа'), _t('группы'), _t('групп')], wd: [_t('день'), _t('дня'), _t('дней')] };
  const kidsLabel = (e) => { const n = e.kids.filter((k) => !k.rest).length + e.kids.filter((k) => k.rest).reduce((t, k) => t + Number(k.name.match(/\((\d+)\)/)?.[1] || 0), 0); const w = KIDS[cfg.rows[1]]; return `${n} ${plural(n, ...w)}`; };
  const title = $derived(titleOf(cfg));
  const colsN = $derived(C ? C.cols.length : 1);

  // строки: первый уровень, второй уровень
  const setDim = (i, d) => { const r = [...cfg.rows]; if (!d) r.splice(i, 1); else { r[i] = d; if (i === 0 && r[1] === d) r.splice(1, 1); } cfg.rows = r; };
  const addLevel = () => { const d = DIMS.find(([k]) => !cfg.rows.includes(k)); if (d) cfg.rows = [cfg.rows[0], d[0]]; };

  // фильтры
  const catsList = $derived(raw ? raw.cats.filter((c) => !c.is_debt && (cfg.what === 'all' || c.type === (cfg.what === 'exp' ? 'EXPENSE' : 'INCOME'))).sort((a, b) => a.name.localeCompare(b.name, 'ru')) : []);
  const accsList = $derived(raw ? raw.accounts.filter((a) => !a.is_foreign) : []);
  const catName = (id) => raw?.cats.find((c) => c.id === id)?.name ?? '?';
  const accName = (id) => raw?.accounts.find((a) => a.id === id)?.name ?? '?';
  const short = (list) => (list.length > 2 ? `${list.slice(0, 2).join(', ')} +${list.length - 2}` : list.join(', '));
  const chips = $derived([
    cfg.f.cats.length && { k: 'cats', l: _t('Категория'), v: short(cfg.f.cats.map(catName)) },
    cfg.f.accs.length && { k: 'accs', l: _t('Счёт'), v: short(cfg.f.accs.map(accName)) },
    cfg.f.shop && { k: 'shop', l: _t('Магазин или текст'), v: `«${cfg.f.shop}»` },
    (cfg.f.min !== '' || cfg.f.max !== '') && { k: 'sum', l: _t('Сумма'), v: [cfg.f.min !== '' && _t('от {a} ₴', { a: fmt(Number(cfg.f.min), 0) }), cfg.f.max !== '' && _t('до {a} ₴', { a: fmt(Number(cfg.f.max), 0) })].filter(Boolean).join(' ') },
    cfg.f.mand && { k: 'mand', l: _t('Траты'), v: cfg.f.mand === 'm' ? _t('обязательные') : _t('необязательные') },
  ].filter(Boolean));
  const FT = [['cats', _t('категория')], ['shop', _t('магазин или текст')], ['accs', _t('счёт')], ['sum', _t('сумма')], ['mand', _t('обязательность')]];
  const clear = (k) => { if (k === 'sum') { cfg.f.min = ''; cfg.f.max = ''; } else cfg.f[k] = k === 'cats' || k === 'accs' ? [] : ''; if (edit === k) edit = ''; };
  const flip = (k, id) => { const l = cfg.f[k]; cfg.f[k] = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; };
  const openEdit = (k) => { edit = edit === k ? '' : k; q = ''; };

  // мои отчёты
  const same = (a, b) => JSON.stringify({ ...a, heat: 0 }) === JSON.stringify({ ...b, heat: 0 });
  const usePreset = (p) => { cfg = { ...clone(p.cfg), heat: cfg.heat }; edit = ''; };
  const save = () => { const n = (naming || '').trim(); if (!n) { naming = null; return; } mine = [...mine.filter((p) => p.name !== n), { name: n, cfg: clone(cfg) }]; naming = null; };
  const drop = (n) => (mine = mine.filter((p) => p.name !== n));

  // структура по столбцам: каждый столбец = 100%, шесть крупных строк и остальное
  const stack = $derived.by(() => {
    if (!C || cfg.cols === 'none' || cfg.cols === 'acc' || cfg.val !== 'sum' || cfg.what === 'all' || !C.rows.length) return null;
    const lead = C.rows.filter((r) => !r.rest).slice(0, 6);
    const cols = C.cols.map((c, i) => {
      const tot = C.totals[i].s;
      const segs = lead.map((r, k) => ({ name: r.name, v: r.cells[i].s, c: COL[k] }));
      const rest = tot - segs.reduce((s, x) => s + x.v, 0);
      if (rest > 0.5) segs.push({ name: _t('Остальное'), v: rest, c: COL[6] });
      return { label: c.label, tot, segs: segs.filter((x) => x.v > 0).map((x) => ({ ...x, p: tot > 0 ? (x.v / tot) * 100 : 0 })) };
    });
    const legend = [...lead.map((r, k) => ({ name: r.name, c: COL[k] })), ...(C.rows.length > 6 ? [{ name: _t('Остальное'), c: COL[6] }] : [])];
    return { cols, legend };
  });
  const span = $derived(`${C?.from.split('-').reverse().join('.').slice(0, 5) ?? ''} – ${C?.to.split('-').reverse().join('.') ?? ''}`);
  const cellTitle = (e, i) => `${e.name} · ${cfg.cols === 'none' ? span : C.cols[i].label}`;
</script>

{#snippet av(e, size)}
  {#if e.logo}<OpAvatar name={e.name} icon="cart" {size} lazy />{:else}<i class="ic" style:width="{size}px" style:height="{size}px"><Icon name={e.icon} size={Math.round(size * 0.58)} /></i>{/if}
{/snippet}

<div class="kc lux">
  <div class="kr">
    <div class="fd"><span>{_t('Что считаем')}</span><div class="sg">{#each WHATS as [k, t] (k)}<button class:on={cfg.what === k} onclick={() => { cfg.what = k; cfg.f.cats = []; }}>{t}</button>{/each}</div></div>
    <i class="sep"></i>
    <div class="fd"><span>{_t('Строки')}</span>
      <div class="lv">
        <label class="pill"><select value={cfg.rows[0]} onchange={(e) => setDim(0, e.currentTarget.value)} aria-label={_t('Первый уровень')}>{#each DIMS as [k, t] (k)}<option value={k}>{t}</option>{/each}</select><i>▾</i></label>
        {#if two}
          <span class="arw">›</span>
          <label class="pill"><select value={cfg.rows[1]} onchange={(e) => setDim(1, e.currentTarget.value)} aria-label={_t('Второй уровень')}>{#each DIMS.filter(([k]) => k !== cfg.rows[0]) as [k, t] (k)}<option value={k}>{t}</option>{/each}<option value="">— {_t('убрать уровень')}</option></select><i>▾</i></label>
        {:else}
          <button class="pill dash" onclick={addLevel}>+ {_t('уровень')}</button>
        {/if}
      </div>
    </div>
    <i class="sep"></i>
    <div class="fd"><span>{_t('Столбцы')}</span><div class="sg">{#each COLS as [k, t] (k)}<button class:on={cfg.cols === k} onclick={() => (cfg.cols = k)}>{t}</button>{/each}</div></div>
  </div>
  <div class="kr">
    <div class="fd"><span>{_t('Значение')}</span><div class="sg">{#each VALS as [k, t] (k)}<button class:on={cfg.val === k} onclick={() => (cfg.val = k)}>{t}</button>{/each}</div></div>
    <i class="sep"></i>
    <div class="fd"><span>{_t('Порядок')}</span><div class="sg"><button class:on={cfg.sort === 'sum'} onclick={() => (cfg.sort = 'sum')}>{_t('По сумме')}</button><button class:on={cfg.sort === 'az'} onclick={() => (cfg.sort = 'az')}>{_t('А–Я')}</button></div></div>
    <i class="sep"></i>
    <div class="fd"><span>{_t('Итоги')}</span><div class="sg">{#each TOTALS as [k, t] (k)}<button class:on={cfg.totals === k} onclick={() => (cfg.totals = k)}>{t}</button>{/each}</div></div>
  </div>
  <div class="fd"><span>{_t('Фильтры')}</span>
    <div class="fl">
      {#each chips as c (c.k)}
        <span class="chip" class:act={edit === c.k}><button class="cv" onclick={() => openEdit(c.k)}>{c.l}: <b>{c.v}</b></button><button class="x" aria-label={_t('Убрать фильтр')} onclick={() => clear(c.k)}>✕</button></span>
      {/each}
      {#each FT.filter(([k]) => !chips.some((c) => c.k === k)) as [k, t] (k)}
        <button class="chip ad" class:act={edit === k} onclick={() => openEdit(k)}>+ {t}</button>
      {/each}
      {#if chips.length}<button class="clr" onclick={() => { for (const c of chips) clear(c.k); }}>{_t('Сбросить все')}</button>{/if}
    </div>
  </div>
  {#if edit}
    <div class="ed">
      {#if edit === 'cats' || edit === 'accs'}
        {@const list = edit === 'cats' ? catsList : accsList}
        <div class="eh"><input class="inp" placeholder={_t('Найти…')} bind:value={q} /><button class="lk" onclick={() => (cfg.f[edit] = [])}>{_t('Снять все')}</button><button class="done" onclick={() => (edit = '')}>{_t('Готово')}</button></div>
        <div class="cbx">
          {#each list.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase())) as x (x.id)}
            <label class="ck"><input type="checkbox" checked={cfg.f[edit].includes(x.id)} onchange={() => flip(edit, x.id)} /><span>{x.name}</span></label>
          {/each}
        </div>
      {:else if edit === 'shop'}
        <div class="eh"><input class="inp wide" placeholder={_t('Название магазина или слово из комментария')} bind:value={cfg.f.shop} /><button class="done" onclick={() => (edit = '')}>{_t('Готово')}</button></div>
      {:else if edit === 'sum'}
        <div class="eh"><span class="lb">{_t('от')}</span><input class="inp num" type="number" min="0" placeholder="0" bind:value={cfg.f.min} /><span class="lb">{_t('до')}</span><input class="inp num" type="number" min="0" placeholder="∞" bind:value={cfg.f.max} /><span class="lb">₴ {_t('за операцию')}</span><button class="done" onclick={() => (edit = '')}>{_t('Готово')}</button></div>
      {:else if edit === 'mand'}
        <div class="eh"><div class="sg"><button class:on={!cfg.f.mand} onclick={() => (cfg.f.mand = '')}>{_t('Все')}</button><button class:on={cfg.f.mand === 'm'} onclick={() => (cfg.f.mand = 'm')}>{_t('Обязательные')}</button><button class:on={cfg.f.mand === 'o'} onclick={() => (cfg.f.mand = 'o')}>{_t('Необязательные')}</button></div><button class="done" onclick={() => (edit = '')}>{_t('Готово')}</button></div>
      {/if}
    </div>
  {/if}
  <div class="ps">
    <span>{_t('Мои отчёты')}</span>
    {#each [...BUILT, ...mine] as p (p.name)}
      <span class="pr" class:on={same(p.cfg, cfg)}><button onclick={() => usePreset(p)}>{p.name}</button>{#if mine.includes(p)}<button class="x" aria-label={_t('Удалить отчёт')} onclick={() => drop(p.name)}>✕</button>{/if}</span>
    {/each}
    {#if naming !== null}
      <!-- svelte-ignore a11y_autofocus -->
      <span class="pr sv"><input class="pn" placeholder={_t('Название отчёта')} bind:value={naming} autofocus onkeydown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') naming = null; }} /><button onclick={save}>{_t('Сохранить')}</button></span>
    {:else}
      <button class="pr sv" onclick={() => (naming = '')}>★ {_t('Сохранить текущий')}</button>
    {/if}
  </div>
</div>

{#if C}
  <div class="tb">
    <div class="tbar">
      <h2>{title}</h2>
      <span class="hint">{two ? _t('▸ раскрыть · ') : ''}{_t('клик по сумме — операции')}</span>
      <label class="hc"><input type="checkbox" bind:checked={cfg.heat} /> {_t('Тепловая карта')}</label>
      {#if two}<button class="bt" onclick={() => (opened = allOpen ? new Set() : new Set(C.rows.map((r) => r.key)))}>{allOpen ? _t('Свернуть всё') : _t('Раскрыть всё')}</button>{/if}
    </div>
    <div class="pt th" style:--n={colsN} class:nt={!showTot} class:ns={!showShare} class:one={cfg.cols === 'none'}>
      <span>{cfg.rows.map((d) => nm(DIMS, d)).join(' › ')}</span>{#each C.cols as c (c.key)}<span>{c.label}</span>{/each}{#if showTot}<span>{_t('Итого')}</span>{/if}{#if showShare}<span>{_t('Доля')}</span>{/if}
    </div>
    {#each C.rows as e (e.key)}
      {@const op = two && opened.has(e.key)}
      <div class="pt l1" class:op class:two style:--n={colsN} class:nt={!showTot} class:ns={!showShare} class:one={cfg.cols === 'none'}>
        <span class="nm">
          {#if two}<button class="tg" aria-label={op ? _t('Свернуть') : _t('Раскрыть')} onclick={() => toggle(e.key)}>{op ? '▾' : '▸'}</button>{/if}
          {@render av(e, two ? 26 : 24)}
          <button class="nb" title={_t('Все операции: {a}', { a: e.name })} onclick={() => open(`${e.name} · ${span}`, e.total.ops)}>{e.name}{#if two}<small>· {kidsLabel(e)}</small>{:else}<small>· {e.total.n} {_t('оп.')}</small>{/if}</button>
        </span>
        {#each e.cells as c, i (i)}<span><button class="cl" style:background={heatBg(c.v)} class:neg={cfg.what === 'all' && c.v < 0} disabled={!c.n} onclick={() => open(cellTitle(e, i), c.ops)}>{show(c.v)}</button></span>{/each}
        {#if showTot}<span><button class="tl" disabled={!e.total.n} onclick={() => open(`${e.name} · ${span}`, e.total.ops)}>{show(e.total.v)}</button></span>{/if}
        {#if showShare}<span class="mu">{e.share}%</span>{/if}
      </div>
      {#if op}
        {#each e.kids as k (k.key)}
          <div class="pt l2" style:--n={colsN} class:nt={!showTot} class:ns={!showShare} class:one={cfg.cols === 'none'}>
            <span class="nm">{@render av(k, 22)}<button class="nb" title={_t('Все операции: {a}', { a: k.name })} onclick={() => open(`${e.name} › ${k.name} · ${span}`, k.total.ops)}>{k.name}<small>· {k.total.n} {_t('оп.')}</small></button></span>
            {#each k.cells as c, i (i)}<span><button class="cl" class:neg={cfg.what === 'all' && c.v < 0} disabled={!c.n} onclick={() => open(`${e.name} › ${cellTitle(k, i)}`, c.ops)}>{show(c.v)}</button></span>{/each}
            {#if showTot}<span><button class="tl" disabled={!k.total.n} onclick={() => open(`${e.name} › ${k.name} · ${span}`, k.total.ops)}>{show(k.total.v)}</button></span>{/if}
            {#if showShare}<span class="mu">{k.share}%</span>{/if}
          </div>
        {/each}
      {/if}
    {:else}
      <p class="msg">{_t('По этим настройкам операций нет. Попробуйте убрать фильтр или выбрать другой период.')}</p>
    {/each}
    {#if C.rows.length && cfg.totals === 'both'}
      <div class="pt tot" style:--n={colsN} class:nt={!showTot} class:ns={!showShare} class:one={cfg.cols === 'none'}>
        <span>{_t('Итого')}</span>{#each C.totals as c, i (i)}<span><button disabled={!c.n} onclick={() => open(_t('Итого · {a}', { a: cfg.cols === 'none' ? span : C.cols[i].label }), c.ops)}>{show(c.v)}</button></span>{/each}{#if showTot}<b>{show(C.grand.v)}</b>{/if}{#if showShare}<span>100%</span>{/if}
      </div>
    {/if}
  </div>
  {#if stack}
    <div class="kc lux">
      <div class="tbar in"><h2>{_t('Структура по столбцам')}</h2><span class="hint">{_t('каждый столбец = 100')}%</span></div>
      <div class="stk" style:--n={stack.cols.length}>
        {#each stack.cols as m, j (j)}
          <div class="sc"><div class="st">{#each m.segs as s (s.name)}<i style:height="{s.p}%" style:background={s.c} title="{s.name}: {fmt(s.v, 0)} ₴"></i>{/each}</div><span>{m.label}</span><small>{fmt(m.tot, 0)}</small></div>
        {/each}
      </div>
      <div class="lgd">{#each stack.legend as l (l.name)}<span><i style:background={l.c}></i>{l.name}</span>{/each}</div>
    </div>
  {/if}
{/if}

<style>
  .lux { position: relative; border-radius: 24px; color: #F4EEDD; background: linear-gradient(155deg, #1d1911, #0c0c0b 70%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .3), inset 0 0 0 .5px rgba(232, 194, 119, .38); }
  .kc { display: flex; flex-direction: column; gap: 14px; padding: 18px 20px; }
  .kr { display: flex; align-items: flex-end; gap: 18px; flex-wrap: wrap; }
  .fd { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .fd > span { font-size: 11.5px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: #7D7560; }
  .sep { width: 1px; align-self: stretch; background: rgba(232, 194, 119, .14); }
  .sg { display: flex; gap: 2px; padding: 3px; border-radius: 99px; background: rgba(118, 118, 128, .24); width: max-content; }
  .sg button { height: 32px; padding: 0 13px; border-radius: 99px; font-size: 14px; font-weight: 600; color: #cfc8b3; white-space: nowrap; transition: color .2s, background .2s; }
  .sg button.on { color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 4px 14px -6px rgba(232, 194, 119, .7); }
  .lv { display: flex; align-items: center; gap: 8px; }
  .arw { color: #7D7560; }
  .pill { position: relative; display: inline-flex; align-items: center; height: 38px; border-radius: 12px; background: rgba(255, 255, 255, .06); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .3); font-size: 14px; font-weight: 600; color: #F4EEDD; }
  .pill select { appearance: none; height: 100%; padding: 0 30px 0 14px; border: 0; background: transparent; color: inherit; font: inherit; outline: 0; cursor: pointer; }
  .pill select option { background: #1d1911; color: #F4EEDD; }
  .pill i { position: absolute; right: 12px; font-style: normal; font-size: 11px; color: #E8C277; pointer-events: none; }
  .pill.dash { padding: 0 14px; background: transparent; box-shadow: none; border: 1px dashed rgba(232, 194, 119, .45); color: #E8C277; }
  .fl { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .chip { display: inline-flex; align-items: center; height: 32px; border-radius: 99px; font-size: 13px; color: #cfc8b3; background: rgba(255, 255, 255, .06); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .3); white-space: nowrap; }
  .chip .cv { height: 100%; padding: 0 4px 0 12px; color: inherit; font: inherit; }
  .chip b { color: #E8C277; font-weight: 600; }
  .chip .x { height: 100%; padding: 0 12px 0 6px; color: #9A917B; font-size: 12px; }
  .chip .x:hover { color: #F4EEDD; }
  .chip.ad { padding: 0 12px; background: transparent; box-shadow: none; border: 1px dashed rgba(232, 194, 119, .35); color: #E8C277; }
  .chip.act { box-shadow: inset 0 0 0 1px rgba(232, 194, 119, .8); }
  .clr { font-size: 13px; color: #9A917B; padding: 0 6px; }
  .clr:hover { color: #F4EEDD; }
  .ed { margin-top: -4px; padding: 12px 14px; border-radius: 16px; background: rgba(255, 255, 255, .04); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .25); }
  .eh { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .inp { height: 34px; padding: 0 12px; border: 0; border-radius: 10px; font: inherit; font-size: 14px; color: #F4EEDD; background: rgba(255, 255, 255, .07); color-scheme: dark; outline: 0; width: 220px; }
  .inp:focus { box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .7); }
  .inp.wide { width: 380px; }
  .inp.num { width: 110px; }
  .lb { font-size: 13px; color: #9A917B; }
  .lk { font-size: 13px; color: #9A917B; }
  .done { margin-left: auto; height: 32px; padding: 0 14px; border-radius: 99px; font-size: 13px; font-weight: 600; color: #1a150d; background: linear-gradient(180deg, #F6E3A1, #D9B24C); }
  .cbx { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 2px 12px; margin-top: 10px; max-height: 180px; overflow: auto; }
  .ck { display: flex; align-items: center; gap: 8px; height: 30px; font-size: 13.5px; color: #e6dfca; cursor: pointer; min-width: 0; }
  .ck span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ck input, .hc input { width: 16px; height: 16px; accent-color: #D9B24C; flex: none; }
  .ps { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 12px; border-top: .5px solid rgba(232, 194, 119, .14); }
  .ps > span:first-child { font-size: 13px; color: #9A917B; margin-right: 4px; }
  .pr { display: inline-flex; align-items: center; height: 30px; border-radius: 99px; font-size: 13px; color: #cfc8b3; background: rgba(255, 255, 255, .05); white-space: nowrap; }
  .pr button { height: 100%; padding: 0 12px; color: inherit; font: inherit; }
  .pr .x { padding: 0 10px 0 0; font-size: 11px; color: #9A917B; }
  .pr.on { color: #1a150d; font-weight: 600; background: linear-gradient(180deg, #F6E3A1, #D9B24C); }
  .pr.on .x { color: #5a4512; }
  .pr.sv { padding: 0 12px; background: transparent; border: 1px dashed rgba(232, 194, 119, .45); color: #E8C277; }
  .pr.sv:has(input) { padding: 0 0 0 4px; }
  .pn { height: 26px; width: 200px; border: 0; background: transparent; color: #F4EEDD; font: inherit; outline: 0; padding: 0 8px; }

  .tb { border-radius: 24px; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .24), 0 18px 40px rgba(184, 134, 44, .07); color: #F4EEDD; overflow-x: auto; padding-bottom: 6px; }
  .tbar { display: flex; align-items: center; gap: 14px; padding: 16px 20px 10px; }
  .tbar.in { padding: 0 0 12px; }
  .tbar h2 { margin: 0; font-size: 17px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .hint { flex: 1; text-align: right; font-size: 12px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .tbar.in .hint { text-align: left; }
  .hc { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: #F4EEDD; white-space: nowrap; cursor: pointer; }
  .bt { height: 32px; padding: 0 14px; border-radius: 99px; font-size: 13px; font-weight: 600; color: #F4EEDD; background: rgba(255, 255, 255, .08); white-space: nowrap; }
  .bt:hover { box-shadow: inset 0 0 0 1px rgba(214, 164, 62, .55); }
  .pt { --tc: minmax(96px, 1fr); --sc: 56px; display: grid; grid-template-columns: minmax(240px, 2fr) repeat(var(--n), minmax(84px, 1fr)) var(--tc) var(--sc); min-width: calc(440px + var(--n) * 92px); align-items: center; gap: 6px; padding: 0 20px; min-height: 42px; font-size: 14px; font-variant-numeric: tabular-nums; }
  .pt.nt { --tc: 0; grid-template-columns: minmax(240px, 2fr) repeat(var(--n), minmax(84px, 1fr)) var(--sc); }
  .pt.ns { grid-template-columns: minmax(240px, 2fr) repeat(var(--n), minmax(84px, 1fr)) var(--tc); }
  .pt.nt.ns { grid-template-columns: minmax(240px, 2fr) repeat(var(--n), minmax(84px, 1fr)); }
  .tb .pt.one { grid-template-columns: minmax(0, 1fr) 200px var(--sc); min-width: 0; }
  .tb .pt.one.ns { grid-template-columns: minmax(0, 1fr) 200px; }
  .pt > * { min-width: 0; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pt > :first-child { text-align: left; }
  .pt.th { min-height: 36px; font-size: 11.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #9A917B; }
  .l1 { border-top: 1px solid rgba(255, 255, 255, .06); font-weight: 600; min-height: 46px; }
  .l1.two { font-weight: 600; }
  .l1.op { background: rgba(232, 194, 119, .05); border-top: 1px solid rgba(232, 194, 119, .22); }
  .l2 { min-height: 40px; font-size: 13.5px; color: #cfc8b3; }
  .l2 .nm { padding-left: 34px; }
  .l1:hover, .l2:hover { background: rgba(232, 194, 119, .06); }
  .nm { display: flex; align-items: center; gap: 9px; }
  .tg { width: 18px; flex: none; color: #E8C277; font-size: 12px; text-align: center; }
  .ic { flex: none; border-radius: 8px; display: grid; place-items: center; color: #F0CB82; background: rgba(240, 203, 130, .14); }
  .nb { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; color: inherit; font: inherit; }
  .nb:hover { color: #F6E3A1; }
  .nb small { margin-left: 6px; font-size: 12px; font-weight: 400; color: #7D7560; }
  .pt button.cl, .pt button.tl, .tot button { width: 100%; height: 30px; padding: 0 8px; border-radius: 8px; color: inherit; font: inherit; text-align: right; transition: box-shadow .15s; }
  .pt button.tl { font-weight: 700; }
  .pt button:not(:disabled):hover { box-shadow: inset 0 0 0 1px rgba(232, 194, 119, .55); color: #F6E3A1; cursor: pointer; }
  .pt button:disabled { color: #5d584c; }
  .pt .neg { color: #FF8A7E; }
  .mu { color: #9A917B; font-size: 13px; }
  .tot { min-height: 50px; margin-top: 2px; font-weight: 700; color: #E8C277; border-top: 1px solid rgba(232, 194, 119, .4); }
  .tot b { padding-right: 8px; }
  .msg { text-align: center; color: #9A917B; padding: 40px 20px; }
  .stk { height: 200px; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 18px; }
  .sc { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
  .st { flex: 1; width: 100%; display: flex; flex-direction: column-reverse; gap: 2px; border-radius: 10px; overflow: hidden; background: rgba(255, 255, 255, .04); }
  .st i { display: block; width: 100%; transform-origin: bottom; animation: grow .7s cubic-bezier(.2, .8, .2, 1) both; }
  @keyframes grow { from { transform: scaleY(0); } }
  .sc span { font-size: 12px; color: #9A917B; }
  .sc small { font-size: 11.5px; color: #cfc8b3; font-variant-numeric: tabular-nums; }
  .lgd { display: flex; flex-wrap: wrap; gap: 8px 16px; font-size: 12.5px; color: #cfc8b3; }
  .lgd span { display: flex; align-items: center; gap: 6px; }
  .lgd i { width: 9px; height: 9px; border-radius: 3px; }
  @media (max-width: 1279px) {
    .kc { padding: 14px 16px; gap: 12px; }
    .kr { gap: 12px; }
    .sg button { padding: 0 10px; font-size: 13px; }
    .pt { padding: 0 12px; gap: 3px; font-size: 12.5px; grid-template-columns: minmax(140px, 1.4fr) repeat(var(--n), minmax(58px, 1fr)) var(--tc) var(--sc); min-width: calc(250px + var(--n) * 61px); --tc: minmax(70px, 1fr); --sc: 38px; }
    .pt.nt { grid-template-columns: minmax(140px, 1.4fr) repeat(var(--n), minmax(58px, 1fr)) var(--sc); }
    .pt.ns { grid-template-columns: minmax(140px, 1.4fr) repeat(var(--n), minmax(58px, 1fr)) var(--tc); }
    .pt.nt.ns { grid-template-columns: minmax(140px, 1.4fr) repeat(var(--n), minmax(58px, 1fr)); }
    .pt button.cl, .pt button.tl, .tot button { padding: 0 5px; }
    .nb small { display: none; }
    .l2 .nm { padding-left: 26px; }
    .sep { display: none; }
    .pt.th { font-size: 10.5px; }
    .hint { display: none; }
    .tbar h2 { flex: 1; }
  }
</style>
