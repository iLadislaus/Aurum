<script>
  import { _t, lang, namesFull, emptyNames, trimNames } from './i18n.js';
  import NameFields from './NameFields.svelte';
  import { na, closeNew } from './newacct.svelte.js';
  import { createAccount, loadAccounts } from './data.js';
  import { refresh } from './cache.svelte.js';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  const TYPES = [
    { k: 'cash', t: _t('Наличные'), s: _t('Кошелёк, касса, заначка'), icon: 'wallet' },
    { k: 'env', t: _t('Конверт'), s: _t('Деньги под цель или категорию'), icon: 'mail' },
    { k: 'fx', t: _t('Валютный счёт'), s: _t('USD, EUR, вне общего баланса'), icon: 'dollar' },
    { k: 'debt', t: _t('Долг'), s: _t('Вы должны или должны вам'), icon: 'user' }
  ];
  const PICK = ['wallet', 'cash', 'coin', 'bank', 'gift', 'car', 'home', 'health', 'study', 'sofa', 'family', 'sport', 'film', 'digital', 'cart', 'basket', 'care', 'cloth', 'card'];
  const CURS = [{ c: 'USD', s: '$' }, { c: 'EUR', s: '€' }];
  const DCURS = [{ c: 'UAH', s: '₴' }, { c: 'USD', s: '$' }, { c: 'EUR', s: '€' }];
  const KIND = { cash: _t('Наличные'), env: _t('Конверт'), fx: _t('Валютный счёт · вне общего баланса'), debt: _t('Долг') };

  let type = $state(null);
  let name = $state(''), names = $state(emptyNames()), icon = $state('wallet'), bal = $state(''), cur = $state('USD'), src = $state(false);
  let busy = $state(false), err = $state('');
  // направление долга: 'owe' — я должен (баланс уходит в минус), 'owed' — должны мне (баланс в плюс)
  let dir = $state('owe');

  $effect(() => {
    if (na.open) { type = null; name = ''; names = emptyNames(); icon = 'wallet'; bal = ''; cur = 'USD'; src = false; busy = false; err = ''; dir = 'owe'; }
  });

  const sym = $derived(type === 'fx' ? CURS.find((x) => x.c === cur).s : type === 'debt' ? DCURS.find((x) => x.c === cur).s : '₴');
  // окно по высоте содержимого: на выбор типа короткое, после выбора вырастает ровно под форму, кнопка всегда видна
  const pick = (t) => { type = t.k; icon = t.icon === 'mail' ? 'mail' : t.k === 'fx' ? 'coin' : t.icon; cur = t.k === 'debt' ? 'UAH' : 'USD'; };
  const amount = $derived(Number(String(bal).replace(/\s/g, '').replace(',', '.')) || 0);

  async function create() {
    if (busy) return;
    if (type === 'debt' && !name.trim()) { err = dir === 'owed' ? _t('Укажите, кто вам должен') : _t('Укажите, кому вы должны'); return; }
    if (type !== 'debt' && !namesFull(names)) { err = _t('Заполните название на всех трёх языках'); return; }
    if (type === 'debt' && !amount) { err = _t('Введите сумму долга'); return; }
    busy = true; err = '';
    try {
      await createAccount({ type, name: type === 'debt' ? name.trim() : names[lang].trim(), names: type === 'debt' ? { ru: name.trim(), uk: name.trim(), en: name.trim() } : trimNames(names), icon: type === 'debt' ? 'user' : icon, currency: type === 'fx' || type === 'debt' ? cur : 'UAH', budgetSource: type !== 'fx' && type !== 'debt' && src, balance: type === 'debt' ? (dir === 'owed' ? Math.abs(amount) : -Math.abs(amount)) : amount });
      await refresh('accounts', loadAccounts);
      closeNew();
    } catch (e) { err = e.message || _t('Не удалось создать счёт'); busy = false; }
  }
</script>

<Sheet open={na.open} onclose={closeNew} fit title={type ? TYPES.find((x) => x.k === type).t : _t('Новый счёт')} z={56}>
  {#snippet lead()}
    <button class="bk" class:on={type} aria-label={_t('Назад')} onclick={() => (type = null)}><Icon name="chevron" size={20} /></button>
  {/snippet}
  <div class="stg">
    <div class="s1" class:out={type} class:show={na.open && !type}>
      {#each TYPES as t (t.k)}
        <button class="tl" onclick={() => pick(t)}>
          <span class="ci"><Icon name={t.icon} size={20} /></span>
          <span><b>{t.t}</b><small>{t.s}</small></span>
        </button>
      {/each}
    </div>
    <div class="s2" class:in={type}>
      <div class="pv">
        <span class="ci"><Icon name={icon} size={20} /></span>
        <span class="pm"><b>{(type === 'debt' ? name : names[lang]).trim() || _t('Новый счёт')}</b><small>{type === 'debt' && dir === 'owed' ? _t('Мне должны') : type ? KIND[type] : ''}</small></span>
        <em class:pos={type === 'debt' && dir === 'owed' && amount}>{type === 'debt' && amount ? (dir === 'owed' ? '+' : '−') : ''}{amount ? Math.abs(amount).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0,00'} {sym}</em>
      </div>
      {#if type === 'debt'}
        <div class="dir">
          <button class:s={dir === 'owe'} onclick={() => (dir = 'owe')}>{_t('Я должен')}</button>
          <button class:s={dir === 'owed'} onclick={() => (dir = 'owed')}>{_t('Мне должны')}</button>
        </div>
      {/if}
      <div class="lb">{type === 'debt' ? (dir === 'owed' ? _t('Кто должен') : _t('Кому должны')) : _t('Название')}</div>
      {#if type === 'debt'}<input class="in" placeholder={_t('Например, Nana')} maxlength="24" bind:value={name} oninput={() => (err = '')} />
      {:else}<NameFields bind:names placeholder={_t('Например, Заначка')} max={24} oninput={() => (err = '')} />{/if}
      {#if type !== 'debt'}
        <div class="lb">{_t('Значок')}</div>
        <div class="strip">
          {#each PICK as k (k)}<button class:s={icon === k} aria-label={k} onclick={() => (icon = k)}><Icon name={k} size={19} /></button>{/each}
        </div>
      {/if}
      {#if type === 'fx'}
        <div class="lb">{_t('Валюта')}</div>
        <div class="cur">{#each CURS as x (x.c)}<button class:s={cur === x.c} onclick={() => (cur = x.c)}>{x.c} {x.s}</button>{/each}</div>
      {:else if type === 'debt'}
        <div class="lb">{_t('Валюта')}</div>
        <div class="cur">{#each DCURS as x (x.c)}<button class:s={cur === x.c} onclick={() => (cur = x.c)}>{x.c} {x.s}</button>{/each}</div>
      {/if}
      <div class="lb">{type === 'debt' ? _t('Сумма долга') : _t('Начальный остаток')}</div>
      <input class="in big" inputmode="decimal" placeholder="0,00" bind:value={bal} oninput={() => (err = '')} />
      {#if type !== 'fx' && type !== 'debt'}
        <button class="tg" class:on={src} onclick={() => (src = !src)}><span>{_t('Источник бюджета')}</span><i></i></button>
      {/if}
      {#if err}<p class="er">{err}</p>{/if}
    </div>
  </div>
  {#snippet footer()}
    {#if type}<button class="go" disabled={busy} onclick={create}>{busy ? _t('Создаю…') : type === 'debt' ? _t('Добавить долг') : _t('Создать счёт')}</button>{/if}
  {/snippet}
</Sheet>

<style>
  .bk { position: absolute; left: 4px; top: 2px; width: 32px; height: 28px; color: #C9A24A; opacity: 0; pointer-events: none; transition: opacity .25s; transform: rotate(90deg); z-index: 1; }
  .bk.on { opacity: 1; pointer-events: auto; }
  .stg { display: grid; padding: 0 2px; }
  .s1, .s2 { grid-area: 1 / 1; min-width: 0; overflow: hidden; transition: transform .45s cubic-bezier(.32, .72, 0, 1), opacity .35s, max-height .45s cubic-bezier(.32, .72, 0, 1), visibility 0s .45s; }
  .s1 { max-height: 460px; padding-bottom: calc(18px + var(--safe-b)); }
  .s2 { max-height: 0; transform: translateX(40px); opacity: 0; visibility: hidden; }
  .s1.out { max-height: 0; padding-bottom: 0; transform: translateX(-40px); opacity: 0; visibility: hidden; }
  .s2.in { max-height: 900px; transform: none; opacity: 1; visibility: visible; transition-delay: 0s; }
  .tl { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; background: var(--card); border-radius: 16px; padding: 9px 12px; margin-bottom: 7px; box-shadow: var(--shadow); transition: transform .15s; }
  .tl:active { transform: scale(.97); }
  .s1.show .tl { animation: tin .5s cubic-bezier(.2, .9, .25, 1.1) both; }
  .s1.show .tl:nth-child(1) { animation-delay: .12s; }
  .s1.show .tl:nth-child(2) { animation-delay: .19s; }
  .s1.show .tl:nth-child(3) { animation-delay: .26s; }
  .s1.show .tl:nth-child(4) { animation-delay: .33s; }
  @keyframes tin { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .s1.show .tl { animation: none; } }
  .tl b { display: block; font-size: 15px; font-weight: 600; }
  .tl small, .pm small { display: block; font-size: 12px; color: var(--muted); }
  .ci { width: 38px; height: 38px; border-radius: 50%; flex: none; display: grid; place-items: center; color: #fff; background: linear-gradient(160deg, #EBC77A, #B8862C); box-shadow: 0 1px 2px rgba(120, 80, 10, .25); }
  .pv { display: flex; align-items: center; gap: 11px; background: var(--card); border-radius: 16px; padding: 11px 13px; box-shadow: 0 0 0 .5px rgba(214, 164, 62, .4), 0 10px 24px -14px rgba(214, 164, 62, .5); }
  .pm { flex: 1; min-width: 0; }
  .pm b { display: block; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pv em { font-style: normal; font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pv em.pos { color: var(--pos); }
  .dir { display: flex; gap: 8px; margin-top: 14px; }
  .dir button { flex: 1; padding: 9px 0; border-radius: 12px; background: var(--fill); color: var(--muted); font-size: 14px; font-weight: 500; }
  .dir button.s { background: var(--gold-soft); color: var(--gold); }
  .lb { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin: 14px 4px 6px; }
  .in { width: 100%; box-sizing: border-box; border: 0; outline: 0; border-radius: 13px; padding: 11px 13px; background: var(--fill); color: var(--text); font-size: 16px; -webkit-user-select: text; user-select: text; }
  .in.big { font-size: 24px; font-weight: 600; text-align: center; letter-spacing: -.02em; }
  .strip { display: flex; gap: 8px; overflow-x: auto; padding: 3px 3px 8px; scrollbar-width: none; }
  .strip::-webkit-scrollbar { display: none; }
  .strip button { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: var(--muted); transition: background .2s, color .2s; }
  .strip button.s { color: #fff; background: linear-gradient(160deg, #EBC77A, #B8862C); box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px rgba(214, 164, 62, .7); }
  .cur { display: flex; gap: 8px; }
  .cur button { flex: 1; padding: 9px 0; border-radius: 12px; background: var(--fill); color: var(--muted); font-size: 14px; font-weight: 500; }
  .cur button.s { background: var(--gold-soft); color: var(--gold); }
  .tg { display: flex; justify-content: space-between; align-items: center; width: 100%; margin-top: 12px; padding: 11px 13px; border-radius: 13px; background: var(--card); box-shadow: var(--shadow); font-size: 15px; }
  .tg i { width: 44px; height: 26px; border-radius: 13px; background: var(--fill); position: relative; transition: background .25s; }
  .tg i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, .3); transition: transform .25s cubic-bezier(.3, .7, .4, 1); }
  .tg.on i { background: #C9A24A; }
  .tg.on i::after { transform: translateX(18px); }
  .er { margin: 10px 4px 0; font-size: 13px; color: var(--neg); }
  .go { flex: none; margin: 6px 12px calc(14px + var(--safe-b)); height: 46px; border-radius: 23px; font-size: 16px; font-weight: 600; color: #2A1D05; background: linear-gradient(#EBC77A, #C99A3C); box-shadow: 0 6px 16px -6px rgba(226, 172, 62, .6); }
  .go:disabled { opacity: .6; }
</style>
