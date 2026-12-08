<script>
  import { onMount } from 'svelte';
  import { call, quickKey } from './api.js';

  const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'];
  const TOP = 8; // столько категорий видно сразу, остальные — по «Ещё»

  let state = $state('load'); // load | ready | nokey | error
  let error = $state('');
  let accounts = $state([]);
  let cats = $state([]);
  let today = $state(0);
  let amt = $state('');
  let cat = $state(null);
  let acc = $state(null);
  let note = $state('');
  let more = $state(false);
  let busy = $state(false);
  let done = $state('');
  let msg = $state('');

  const fmt = (v) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(v).replace(/[  ]/g, ' ');
  const value = $derived(Number(amt.replace(',', '.')) || 0);
  const shown = $derived(more ? cats : cats.slice(0, TOP));
  const ready = $derived(value > 0 && cat != null && acc != null && !busy);

  async function load() {
    if (!quickKey()) { state = 'nokey'; return; }
    try {
      const r = await call({ action: 'refs' });
      accounts = r.accounts; cats = r.cats; today = r.today;
      if (acc == null) acc = accounts[0]?.id ?? null;
      if (cat != null && !cats.some((c) => c.id === cat)) cat = null;
      state = 'ready';
    } catch (e) {
      error = e.message; state = 'error';
    }
  }
  onMount(() => {
    load();
    // вернулись на страницу с экрана «Домой» — обновляем сумму за сегодня
    const vis = () => { if (document.visibilityState === 'visible' && state !== 'load') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  });

  function press(k) {
    done = ''; msg = '';
    if (k === '⌫') { amt = amt.slice(0, -1); return; }
    if (k === ',') { if (!amt.includes(',')) amt = (amt || '0') + ','; return; }
    const [, dec = null] = amt.split(',');
    if (dec != null && dec.length >= 2) return;
    if (amt.replace(',', '').length >= 8) return;
    amt = amt === '0' ? k : amt + k;
  }

  async function save() {
    if (!ready) { msg = value > 0 ? 'Выберите категорию' : 'Введите сумму'; return; }
    busy = true; msg = '';
    try {
      const r = await call({ amount: value, cat, acc, note: note.trim() });
      done = r.message; today += value;
      amt = ''; note = ''; cat = null; more = false;
    } catch (e) {
      msg = e.message;
    } finally {
      busy = false;
    }
  }
</script>

<main>
  <header>
    <h1>Трата</h1>
    {#if state === 'ready'}<span class="today">сегодня {fmt(today)} ₴</span>{/if}
  </header>

  {#if state === 'load'}
    <p class="hint">Загружаю…</p>
  {:else if state === 'nokey'}
    <div class="card note-card">
      <b>Нет ключа доступа.</b>
      Откройте ссылку со словом <code>#k=</code>, которую прислал владелец Aurum, и уже с неё добавьте страницу на экран «Домой».
    </div>
  {:else if state === 'error'}
    <div class="card note-card">
      <b>{error}</b>
      <button class="retry" onclick={() => { state = 'load'; load(); }}>Повторить</button>
    </div>
  {:else}
    <div class="sum card" class:empty={!amt}>
      <span class="lbl" class:ok={done}>{done || 'Сумма'}</span>
      <span class="val">{amt || '0'} ₴</span>
    </div>

    <div class="cats">
      {#each shown as c (c.id)}
        <button class="chip" class:on={cat === c.id} onclick={() => { cat = c.id; done = ''; msg = ''; }}>{c.name}</button>
      {/each}
      {#if cats.length > TOP}
        <button class="chip ghost" onclick={() => (more = !more)}>{more ? 'Свернуть' : 'Ещё…'}</button>
      {/if}
    </div>

    {#if accounts.length > 1}
      <div class="seg" style="--n: {accounts.length}">
        {#each accounts as a (a.id)}
          <button class:on={acc === a.id} onclick={() => (acc = a.id)}>{a.name}</button>
        {/each}
      </div>
    {/if}

    <input class="note" placeholder="Заметка" maxlength="200" bind:value={note} />

    <div class="pad">
      {#each KEYS as k}
        <button onclick={() => press(k)} aria-label={k === '⌫' ? 'Стереть' : k}>{k}</button>
      {/each}
    </div>

    {#if msg}<p class="msg">{msg}</p>{/if}
    <button class="save" class:dim={!ready} disabled={busy} onclick={save}>{busy ? 'Записываю…' : 'Записать'}</button>
  {/if}
</main>

<style>
  :global(html), :global(body) { margin: 0; height: 100%; background: #000; overscroll-behavior: none; }
  :global(*) { box-sizing: border-box; -webkit-tap-highlight-color: transparent; -webkit-user-select: none; user-select: none; }
  :global(input) { -webkit-user-select: text; user-select: text; }
  :global(#app) { position: fixed; inset: 0; }
  main {
    height: 100%; display: flex; flex-direction: column; gap: 12px;
    padding: max(14px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif;
    color: #F4EEDD; background: radial-gradient(420px 300px at 85% -5%, rgba(184,137,43,.22), transparent 60%), #000;
  }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  header { display: flex; justify-content: space-between; align-items: baseline; padding-top: 6px; }
  h1 { margin: 0; font-size: 28px; font-weight: 700; }
  .today { font-size: 14px; color: #98989F; font-variant-numeric: tabular-nums; }
  .hint { color: #98989F; }
  .card { border-radius: 20px; background: linear-gradient(160deg, #1f1a10, #111); border: 1px solid rgba(240,203,130,.45); }
  .note-card { padding: 16px; line-height: 1.45; font-size: 15px; display: flex; flex-direction: column; gap: 10px; }
  .note-card code { color: #F0CB82; }
  .retry { align-self: flex-start; color: #F0CB82; font-weight: 600; }
  .sum { padding: 12px 18px; display: flex; flex-direction: column; gap: 2px; }
  .lbl { font-size: 13px; color: #98989F; min-height: 17px; }
  .val {
    font-size: 42px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums;
    background: linear-gradient(90deg, #F6E3A1, #D9B24C); -webkit-background-clip: text; background-clip: text; color: transparent;
  }
  .lbl.ok { color: #30D158; font-weight: 600; }
  .sum.empty .val { opacity: .45; }
  .cats { display: flex; flex-wrap: wrap; gap: 8px; overflow-y: auto; min-height: 44px; flex: 1 1 auto; align-content: flex-start; }
  .chip {
    height: 36px; padding: 0 14px; border-radius: 18px; font-size: 14px; font-weight: 600;
    border: 1px solid rgba(240,203,130,.35); background: #1C1C1E; white-space: nowrap;
  }
  .chip.on { border-color: transparent; color: #1a150d; background: linear-gradient(135deg, #F6E3A1, #D9B24C); }
  .chip.ghost { color: #F0CB82; background: transparent; }
  .seg { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 4px; padding: 3px; border-radius: 12px; background: rgba(118,118,128,.24); }
  .seg button { height: 34px; border-radius: 9px; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .seg button.on { color: #1a150d; background: #F0CB82; }
  .note { height: 40px; border-radius: 12px; border: 0; background: #1C1C1E; color: #F4EEDD; padding: 0 14px; font: inherit; font-size: 16px; outline: none; }
  .note::placeholder { color: #8e8e93; }
  .pad { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; flex: none; }
  .pad button { height: 50px; border-radius: 14px; background: #1C1C1E; font-size: 24px; font-weight: 500; }
  .pad button:active { background: #2C2C2E; }
  .msg { margin: 0; text-align: center; font-size: 14px; color: #FF6961; }
  .save {
    flex: none; height: 54px; border-radius: 18px; font-size: 18px; font-weight: 700; color: #1a150d;
    background: linear-gradient(135deg, #F6E3A1, #D9B24C 60%, #B8892B);
  }
  .save.dim { opacity: .55; }
</style>
