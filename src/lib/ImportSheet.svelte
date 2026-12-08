<script>
  import { _t } from './i18n.js';
  // Импорт операций из Excel или CSV: файл → какие колонки что значат → проверка → запись
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';
  import { imp, closeImport } from './importwin.svelte.js';
  import { readTable, guessMap, buildOps, markDupes, FIELDS } from './opsImport.js';
  import { loadAccList, loadCategories, loadOpsRange, importOps } from './data.js';
  import { refresh } from './cache.svelte.js';
  import { keys } from './desktop.svelte.js';
  import { prefetchAll } from './prefetch.js';
  import { cash } from './format.js';

  let table = $state(null), fileName = $state(''), map = $state({}), acc0 = $state(null);
  let accs = $state([]), cats = $state([]), existing = $state([]);
  let err = $state(''), busy = $state(false), done = $state(0), skipDup = $state(true), over = $state(false);
  let picker = $state();

  $effect(() => {
    if (!imp.open) return;
    refresh('ops.accs', loadAccList).then((d) => { accs = d.list; if (acc0 == null) acc0 = d.list.find((a) => !a.mono && !a.foreign)?.id ?? null; }).catch(() => {});
    refresh('cats', loadCategories).then((d) => (cats = d.list)).catch(() => {});
    loadOpsRange(null, null).then((d) => (existing = d.ops)).catch(() => {});
  });

  function reset() { table = null; fileName = ''; map = {}; err = ''; done = 0; busy = false; }
  function close() { closeImport(); setTimeout(reset, 400); }

  async function take(file) {
    if (!file) return;
    err = ''; done = 0;
    try {
      const t = await readTable(file);
      if (!t.rows.length) throw new Error(_t('В файле нет строк с данными'));
      table = t; fileName = file.name; map = guessMap(t.head);
    } catch (e) { err = e.message || _t('Не удалось прочитать файл'); table = null; }
  }
  const drop = (e) => { e.preventDefault(); over = false; take(e.dataTransfer?.files?.[0]); };

  let own = $derived(accs.filter((a) => !a.mono));
  let list = $derived(table ? markDupes(buildOps(table, map, { accs, cats, acc0 }), existing) : []);
  let good = $derived(list.filter((o) => !o.err && !(skipDup && o.dup)));
  let bad = $derived(list.filter((o) => o.err));
  let dups = $derived(list.filter((o) => !o.err && o.dup).length);
  let total = $derived(good.reduce((s, o) => s + (o.action === 'EXPENSE' ? -o.amount : o.amount), 0));
  const KIND = { EXPENSE: _t('Расход'), INCOME: _t('Доход'), RETURN: _t('Возврат') };
  const dd = (o) => { const [y, m, d] = o.day.split('-'); return `${d}.${m}.${y}`; };

  async function go() {
    if (!good.length || busy) return;
    busy = true; err = '';
    try {
      done = await importOps(good);
      keys.changed++;
      prefetchAll(true);
    } catch (e) { err = (e.done ? _t('Загружено {a}, дальше ошибка: ', { a: e.done }) : '') + (e.message || _t('Не удалось загрузить')); done = e.done || 0; }
    busy = false;
  }
</script>

<Sheet open={imp.open} onclose={close} title={_t('Импорт операций')} sub={table ? fileName : _t("Excel (.xlsx) или CSV")} z={58} wide fit>
  {#if done && !err}
    <div class="ok"><span class="ci"><Icon name="check" size={26} /></span><b>{_t('Загружено')} {done} {done === 1 ? _t('операция') : done < 5 ? _t('операции') : _t('операций')}</b><p>{_t('Они уже в списке операций и в балансах счетов.')}</p></div>
  {:else if !table}
    <button class="dz" class:over ondragover={(e) => { e.preventDefault(); over = true; }} ondragleave={() => (over = false)} ondrop={drop} onclick={() => picker.click()}>
      <span class="ci"><Icon name="down" size={24} /></span>
      <b>{_t('Перетащите файл сюда или нажмите, чтобы выбрать')}</b>
      <small>{_t('Подойдёт выгрузка из Aurum, выписка банка или своя таблица: нужны хотя бы дата и сумма')}</small>
    </button>
    <input type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden bind:this={picker} onchange={(e) => { take(e.currentTarget.files[0]); e.currentTarget.value = ''; }} />
    {#if err}<p class="er">{err}</p>{/if}
  {:else}
    <div class="lb">{_t('Колонки файла')}</div>
    <div class="map">
      {#each FIELDS as [k, label] (k)}
        <label><span>{label}{#if k === 'date' || k === 'amount'}<i>*</i>{/if}</span>
          <select bind:value={map[k]}>
            <option value={undefined}>—</option>
            {#each table.head as h, i}<option value={i}>{h}</option>{/each}
          </select>
        </label>
      {/each}
      <label><span>{_t('Счёт по умолчанию')}</span>
        <select bind:value={acc0}>{#each own as a (a.id)}<option value={a.id}>{a.name}</option>{/each}</select>
      </label>
    </div>
    <p class="hint">{_t('Минус в сумме — расход, плюс — доход. Категории ищутся по названию, остальные будут «Без категории». Банковские счета Monobank не выбираются: их операции приходят из банка.')}</p>

    <div class="stat">
      <div><span>{_t('Будет добавлено')}</span><b>{good.length}</b></div>
      <div><span>{_t('Итого')}</span><b class:pos={total > 0}>{total > 0 ? '+' : ''}{cash(total, 0)}</b></div>
      <div><span>{_t('Уже есть похожие')}</span><b>{dups}</b></div>
      <div><span>{_t('С ошибками')}</span><b class:neg={bad.length > 0}>{bad.length}</b></div>
    </div>
    {#if dups}<label class="tg"><input type="checkbox" bind:checked={skipDup} /> {_t('Пропустить похожие на уже добавленные (тот же день, сумма и счёт)')}</label>{/if}

    <div class="tb">
      <div class="tr th"><span>{_t('Дата')}</span><span>{_t('Название')}</span><span>{_t('Категория')}</span><span>{_t('Счёт')}</span><span class="r">{_t('Сумма')}</span></div>
      {#each list.slice(0, 60) as o (o.line)}
        {#if o.err}
          <div class="tr bad"><span>{_t('Строка')} {o.line}</span><span class="wide">{o.err}</span></div>
        {:else}
          <div class="tr" class:dim={o.dup && skipDup}><span>{dd(o)}</span><span class="nm">{o.note || '—'}{#if o.dup}<em>{_t('похожая есть')}</em>{/if}</span><span class="mu">{o.catName}</span><span class="mu">{o.accName}</span><span class="r" class:pos={o.action !== 'EXPENSE'}>{o.action === 'EXPENSE' ? '−' : '+'}{cash(o.amount, 2, o.currency).replace('−', '')}<small>{KIND[o.action]}</small></span></div>
        {/if}
      {/each}
      {#if list.length > 60}<div class="more">{_t('и ещё')} {list.length - 60} {_t('строк')}</div>{/if}
    </div>
    {#if err}<p class="er">{err}</p>{/if}
  {/if}

  {#snippet footer()}
    {#if done && !err}
      <button class="go" onclick={close}>{_t('Готово')}</button>
    {:else if table}
      <div class="ft"><button class="sec" onclick={reset}>{_t('Другой файл')}</button><button class="go" disabled={busy || !good.length} onclick={go}>{busy ? _t('Загружаю…') : _t('Загрузить {a}', { a: good.length })}</button></div>
    {/if}
  {/snippet}
</Sheet>

<style>
  .dz { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 100%; padding: 46px 24px; border-radius: 22px; border: 1.5px dashed rgba(214, 164, 62, .55); color: var(--text); text-align: center; transition: background .2s, border-color .2s; }
  .dz:hover, .dz.over { background: var(--gold-soft); border-color: var(--gold); }
  .dz b { font-size: 16px; }
  .dz small { max-width: 420px; color: var(--muted); font-size: 13px; line-height: 1.4; }
  .ci { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: linear-gradient(160deg, #EBC77A, #B8862C); box-shadow: 0 8px 20px -8px rgba(226, 172, 62, .7); }
  .lb { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin: 4px 4px 8px; }
  .map { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .map label { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 12px; color: var(--muted); }
  .map i { color: var(--gold); font-style: normal; margin-left: 2px; }
  select { width: 100%; height: 36px; padding: 0 10px; border: 0; border-radius: 11px; background: var(--fill); color: var(--text); font: inherit; font-size: 14px; outline: 0; text-overflow: ellipsis; }
  select:focus { box-shadow: 0 0 0 2px #D9B865; }
  .hint { margin: 10px 4px 14px; font-size: 12.5px; line-height: 1.45; color: var(--muted); }
  .stat { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 12px; border-radius: 20px; color: #F4EEDD; background: linear-gradient(155deg, #1d1911, #0c0c0b 70%); box-shadow: inset 0 1px 0 rgba(255, 232, 160, .35), inset 0 0 0 .5px rgba(232, 194, 119, .4); }
  .stat div { padding: 8px 11px; border-radius: 13px; background: rgba(255, 255, 255, .05); min-width: 0; }
  .stat span { display: block; font-size: 11.5px; color: #9c9582; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .stat b { font-size: 18px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .stat .pos { color: #30D158; } .stat .neg { color: #FF8A7E; }
  .tg { display: flex; align-items: center; gap: 9px; margin: 12px 4px 0; font-size: 13.5px; }
  .tg input { width: 17px; height: 17px; accent-color: #D9B24C; }
  .tb { margin-top: 14px; border-radius: 18px; background: var(--card); overflow: hidden; }
  .tr { display: grid; grid-template-columns: 92px minmax(0, 2fr) minmax(0, 1.3fr) minmax(0, 1fr) 140px; gap: 10px; align-items: center; padding: 9px 16px; font-size: 13.5px; border-top: .5px solid var(--line); }
  .tr > span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .th { border-top: 0; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
  .r { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
  .r small { display: block; font-size: 11px; font-weight: 400; color: var(--muted); }
  .pos { color: var(--pos); }
  .mu { color: var(--muted); }
  .nm em { margin-left: 8px; padding: 1px 7px; border-radius: 99px; font-size: 11px; font-style: normal; color: var(--gold); background: var(--gold-soft); }
  .dim { opacity: .45; }
  .bad { color: var(--neg); }
  .bad .wide { grid-column: 2 / -1; }
  .more { padding: 10px; text-align: center; font-size: 12.5px; color: var(--muted); border-top: .5px solid var(--line); }
  .er { margin: 12px 4px 0; color: var(--neg); font-size: 13.5px; }
  .ok { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 40px 20px; text-align: center; }
  .ok b { font-size: 18px; }
  .ok p { margin: 0; color: var(--muted); font-size: 14px; }
  .ft { display: flex; gap: 10px; margin: 6px 12px calc(14px + var(--safe-b)); }
  .ft .go { flex: 1; margin: 0; }
  .go { flex: none; margin: 6px 12px calc(14px + var(--safe-b)); height: 46px; border-radius: 23px; font-size: 16px; font-weight: 600; color: #2A1D05; background: linear-gradient(#EBC77A, #C99A3C); box-shadow: 0 6px 16px -6px rgba(226, 172, 62, .6); }
  .go:disabled { opacity: .6; }
  .sec { height: 46px; padding: 0 22px; border-radius: 23px; font-size: 15px; font-weight: 600; color: var(--gold); background: var(--gold-soft); }
  @media (max-width: 700px) {
    .map, .stat { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tr { grid-template-columns: 74px minmax(0, 1fr) 110px; }
    .tr > span:nth-child(3), .tr > span:nth-child(4) { display: none; }
  }
</style>
