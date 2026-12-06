<script>
  import { view } from './desktop.svelte.js';
  // Окно «Подключённые приложения»: код для подключения Garage, список связей, отключение
  import { untrack } from 'svelte';
  import { aw, closeApps } from './appswin.svelte.js';
  import { loadLinks, createCode, cancelCode, revokeLink, showCode, CODE_MIN } from './apps.js';
  import { loadCategories } from './data.js';
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';

  let links = $state(null), cats = $state([]), catId = $state(0), code = $state(null), busy = $state(false), msg = $state(''), bad = $state(false), copied = $state(false);
  let left = $state(0);
  const say = (t, b = false) => { msg = t; bad = b; };

  const active = $derived((links || []).filter((l) => l.status === 'active'));
  const catName = $derived(cats.find((c) => c.id === catId)?.name || '');

  async function load() {
    try {
      links = await loadLinks();
      if (code && links.some((l) => l.id === code.id && l.status === 'active')) { code = null; say('Garage подключён'); }
      else if (code && !links.some((l) => l.id === code.id)) code = null;
    } catch (e) { say(e.message || 'Нет связи', true); }
  }
  async function loadCats() {
    try {
      cats = (await loadCategories()).list.filter((c) => c.type === 'EXPENSE');
      if (!catId) catId = (cats.find((c) => /^(transport|транспорт)/i.test(c.name)) || cats[0])?.id || 0;
    } catch { /* выбор категории покажется пустым */ }
  }

  $effect(() => {
    if (!aw.open) return;
    untrack(() => { say(''); code = null; copied = false; load(); if (!cats.length) loadCats(); });
  });

  // пока показан код, проверяем, ввели ли его в Garage, и считаем оставшееся время
  $effect(() => {
    if (!aw.open || !code) return;
    const exp = new Date(code.expires);
    // секунды считаем в локальной переменной: чтение left здесь перезапускало бы эффект каждую секунду
    const tick = () => { const s = Math.max(0, Math.ceil((exp - Date.now()) / 1000)); left = s; if (!s) { code = null; say('Код истёк, получите новый', true); } };
    tick();
    const t1 = setInterval(tick, 1000), t2 = setInterval(load, 3000);
    return () => { clearInterval(t1); clearInterval(t2); };
  });

  async function run(job) {
    if (busy) return;
    busy = true; say('');
    try { await job(); } catch (e) { say(e.message || 'Не получилось, попробуйте ещё раз', true); }
    busy = false;
  }
  const getCode = () => run(async () => { if (!catId) throw new Error('Выберите категорию'); code = await createCode(catId); copied = false; });
  const stopCode = () => run(async () => { await cancelCode(code.id); code = null; });
  const off = (l) => run(async () => { await revokeLink(l.id); await load(); say('Garage отключён'); });
  async function copy() {
    try { await navigator.clipboard.writeText(code.code); copied = true; } catch { /* копирование недоступно */ }
  }

  const day = (iso) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    return m < 2 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : day(iso);
  };
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>

<Sheet open={aw.open} onclose={closeApps} title="Подключённые приложения" sub={active.length ? `${active.length} подключено` : ''} z={50} fit={view.desktop}>
  {#if active.length}
    <div class="grp">
      {#each active as l (l.id)}
        <div class="it">
          <span class="ic"><Icon name="car" size={17} /></span>
          <span class="m"><b>Garage</b><small>{l.category} · с {day(l.claimed_at || l.created_at)}{l.last_used_at ? ' · заходил ' + ago(l.last_used_at) : ''}</small></span>
          <button class="off" disabled={busy} onclick={() => off(l)}>Отключить</button>
        </div>
      {/each}
    </div>
  {/if}

  {#if code}
    <div class="card code" role="status">
      <small>Код для Garage</small>
      <b>{showCode(code.code)}</b>
      <p>Откройте Garage → «Я» → «Aurum» и введите код. Он действует ещё {mmss(left)}.</p>
      <button class="go" onclick={copy}>{copied ? 'Скопировано' : 'Скопировать код'}</button>
      <button class="rm" disabled={busy} onclick={stopCode}>Отменить</button>
    </div>
  {:else}
    <div class="card">
      <p class="lead">Garage будет видеть операции одной категории за текущий месяц, чтобы находить заправки.</p>
      <ul>
        <li><Icon name="check" size={13} />дата, сумма, название и карта операции</li>
        <li class="no"><Icon name="close" size={13} />не видит другие категории, счета и балансы</li>
        <li class="no"><Icon name="close" size={13} />ничего не может изменить в Aurum</li>
      </ul>
      <label class="r"><span>Категория</span>
        <select value={catId} onchange={(e) => { catId = Number(e.currentTarget.value); }} aria-label="Категория для Garage">
          {#each cats as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
        </select>
      </label>
      <button class="go" disabled={busy || !catId} onclick={getCode}>{busy ? 'Готовлю…' : active.length ? 'Подключить ещё раз' : 'Подключить Garage'}</button>
      <p class="hint">Aurum покажет код на {CODE_MIN} минут. Доступ: {catName || 'категория'}.</p>
    </div>
  {/if}
  {#if msg}<p class="msg" class:bad role="status">{msg}</p>{/if}
</Sheet>

<style>
  .grp, .card { margin-bottom: 12px; border-radius: 18px; background: var(--card); box-shadow: var(--shadow); overflow: hidden; }
  .card { padding: 14px 16px; }
  .it { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 11px 14px; position: relative; }
  .it + .it::before { content: ""; position: absolute; top: 0; left: 58px; right: 0; height: .5px; background: var(--line); }
  .ic { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--gold-soft); color: var(--gold); flex: none; }
  .m { flex: 1; min-width: 0; }
  .m b { display: block; font-weight: 500; font-size: 15px; }
  .m small { display: block; color: var(--muted); font-size: 12px; }
  .off { min-height: 36px; padding: 0 12px; border-radius: 18px; font-size: 13px; font-weight: 600; color: var(--neg); background: var(--fill); flex: none; }
  .lead { margin: 0 0 10px; font-size: 14px; line-height: 1.4; }
  ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; font-size: 13px; }
  li { display: flex; align-items: center; gap: 8px; color: var(--pos); }
  li.no { color: var(--muted); }
  .r { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: .5px solid var(--line); font-size: 15px; }
  .r span { color: var(--muted); flex: none; }
  select { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: 16px; font-weight: 600; text-align: right; text-align-last: right; }
  .go, .rm { display: block; width: 100%; min-height: 46px; border-radius: 23px; font-size: 16px; font-weight: 600; margin-top: 10px; }
  .go { color: #2A1D05; background: linear-gradient(#EBC77A, #C99A3C); }
  .rm { font-size: 14px; color: var(--neg); background: var(--fill); }
  button:disabled { opacity: .5; }
  .hint { margin: 10px 0 0; text-align: center; font-size: 12px; color: var(--muted); }
  .code { text-align: center; }
  .code small { font-size: 12px; color: var(--muted); }
  .code b { display: block; margin: 6px 0 8px; font-size: 34px; font-weight: 700; letter-spacing: .12em; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--gold); }
  .code p { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.4; }
  .msg { margin: 4px 4px 0; text-align: center; font-size: 13px; color: var(--pos); }
  .msg.bad { color: var(--neg); }
</style>
