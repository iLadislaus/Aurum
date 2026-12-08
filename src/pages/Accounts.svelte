<script>
  import { _t, MONTHS_SHORT, MONTHS_GEN, LOC } from '../lib/i18n.js';
  import { onMount } from 'svelte';
  import { loadAccounts } from '../lib/data.js';
  import { loadRates, cachedRates } from '../lib/rate.js';
  import { peek, refresh } from '../lib/cache.svelte.js';
  import { cash, fmt } from '../lib/format.js';
  import Icon from '../lib/Icon.svelte';
  import BalanceDetail from '../home/BalanceDetail.svelte';
  import AccRow from '../accounts/AccRow.svelte';
  import SwipeRow from '../lib/SwipeRow.svelte';
  import { openCtx } from '../lib/ctxmenu.svelte.js';
  import { openAcct } from '../lib/acctsheet.svelte.js';
  import { openDelete } from '../lib/delacct.svelte.js';
  import { openEdit } from '../lib/editacct.svelte.js';
  import { openNew } from '../lib/newacct.svelte.js';
  import { openNewOp } from '../lib/newop.svelte.js';
  import { flyOpen } from '../lib/fly.js';
  import { envIcon } from '../lib/icons.js';
  import { view } from '../lib/desktop.svelte.js';
  import { longpress } from '../lib/longpress.js';
  import { openDist } from '../lib/budget.svelte.js';
  import WalletPair from '../accounts/WalletPair.svelte';
  import EnvInfo from '../accounts/EnvInfo.svelte';
  let envInfo = $state(false);

  // Меню по долгому нажатию: «Новая операция» и «Перевод» открывают окно со счётом, с которого нажали; остальное подключим позже
  const op = (id) => ({ t: _t('Новая операция'), icon: 'plus', run: () => openNewOp(null, { acc: id }) });
  const tr = (id) => ({ t: _t('Перевод'), icon: 'swap', run: () => openNewOp(null, { acc: id, type: 'TRANSFER' }) });
  const ed = { t: _t('Изменить'), icon: 'pen' };
  const del = { t: _t('Удалить'), icon: 'trash', danger: true, sep: true };
  const menuCard = (el, id) => openCtx(el, [op(id), tr(id), ed, { t: _t('Скрыть счёт'), icon: 'eyeoff', sep: true }]);
  // «Изменить» у ручных счетов открывает окно с названием, значком и источником бюджета
  const edit = (a, kind) => ({ t: _t('Изменить'), icon: 'pen', run: () => openEdit({ id: a.id, name: a.name, icon: a.icon, src: a.src, kind }) });
  // «Удалить»: все операции счёта переносятся на другой счёт, потом счёт удаляется
  const rm = (a, kind) => ({ ...del, run: () => openDelete({ id: a.id, name: a.name, kind, balance: a.balance, currency: a.currency }) });
  const menuCash = (el, a, kind = 'cash') => openCtx(el, [op(a.id), tr(a.id), edit(a, kind), rm(a, kind)]);
  const menuEnv = (el, a) => openCtx(el, [op(a.id), tr(a.id), edit(a, 'env'), rm(a, 'env')]);
  const menuDebt = (el, a) => openCtx(el, [op(a.id), tr(a.id), edit(a, 'debt'), rm(a, 'debt')]);

  let d = $derived(peek('accounts'));
  let rates = $state(cachedRates());
  let err = $state('');
  let shown = $state(false);
  let monoOpen = $state(false);
  const toggleMono = () => (monoOpen = !monoOpen);

  onMount(async () => {
    if (d) requestAnimationFrame(() => requestAnimationFrame(() => (shown = true)));
    try {
      const [, r] = await Promise.all([refresh('accounts', loadAccounts), loadRates()]);
      if (r) rates = r;
    } catch (e) { if (!d) { err = e.message || _t('Не удалось загрузить данные'); return; } }
    requestAnimationFrame(() => requestAnimationFrame(() => (shown = true)));
  });

  const CUR = { USD: '$', EUR: '€' };
  const uniq = (l) => [...new Set(l)];
  let envList = $derived(d ? d.envs : []);
  // два кошелька «Он / Она»: «Кошелёк» и «Кошелёк N» показываем парой; остальные наличные — как раньше
  const isWallet = (c) => /^(кошел[её]к|гаманець|wallet)/i.test(c.raw ?? c.name);
  let pair = $derived.by(() => {
    const w = (d?.cashes ?? []).filter(isWallet);
    if (w.length !== 2) return null;
    const her = w.find((c) => /\sN\s*$/i.test(c.raw ?? c.name));
    return her ? { he: w.find((c) => c !== her), she: her } : null;
  });
  let boxes = $derived((d?.cashes ?? []).filter((c) => !pair || (c !== pair.he && c !== pair.she)));

  // пустые конверты прячутся под стрелкой, как в iOS
  const isEmpty = (e) => Math.abs(e.balance) < 0.005;
  let envFull = $derived(envList.filter((e) => !isEmpty(e)));
  let envEmpty = $derived(envList.filter(isEmpty));
  let emptyOpen = $state(false);
  // общий конверт: коротко, сколько в каждом кармашке («Rent 500 · Credit 0»)

  // долг показываем в той валюте, в которой он взят (красным, со знаком минус); для валютного долга мелко под ним примерно в гривнах по курсу
  let debts = $derived.by(() => {
    if (!d) return [];
    return d.debts.map((x) => {
      const rate = x.currency === 'UAH' ? 1 : rates?.[x.currency];
      const own = '−' + fmt(x.amount, x.amount % 1 ? 2 : 0) + ' ' + (CUR[x.currency] ?? '₴');
      return { ...x, uah: rate ? x.amount * rate : null, amount: own, small: x.currency !== 'UAH' && rate ? '≈ ' + fmt(x.amount * rate, 0) + ' ₴' : '' };
    });
  });
  // долги в гривнах по курсу; без курса учитываем только гривневые
  let debtSum = $derived(debts.reduce((t, x) => t + (x.uah ?? 0), 0));
  // «Мне должны»: так же в валюте долга, зелёным со знаком плюс; под ним для валютного примерно в гривнах
  let credits = $derived.by(() => {
    if (!d) return [];
    return (d.credits ?? []).map((x) => {
      const rate = x.currency === 'UAH' ? 1 : rates?.[x.currency];
      const own = '+' + fmt(x.amount, x.amount % 1 ? 2 : 0) + ' ' + (CUR[x.currency] ?? '₴');
      return { ...x, uah: rate ? x.amount * rate : null, amount: own, small: x.currency !== 'UAH' && rate ? '≈ ' + fmt(x.amount * rate, 0) + ' ₴' : '' };
    });
  });
  let creditSum = $derived(credits.reduce((t, x) => t + (x.uah ?? 0), 0));
  // «Мне вернули» — перевод из счёта должника на карту; сумма списывается с его долга
  const back = (id) => openNewOp(null, { acc: id, type: 'TRANSFER' });
  const menuCredit = (el, a) => openCtx(el, [{ t: _t('Мне вернули'), icon: 'swap', run: () => back(a.id) }, edit(a, 'debt'), rm(a, 'debt')]);
  const date = new Date().toLocaleDateString(LOC, { month: 'long', year: 'numeric' });

  // компьютер: баланс на конец каждого из шести месяцев — от текущего назад по накоплениям с Главной
  const hist = $derived.by(() => {
    const ms = peek('home')?.months;
    if (!d || !ms?.length) return null;
    let b = d.total;
    const out = [];
    for (let i = ms.length - 1; i >= 0; i--) { out.unshift({ m: ms[i].label, v: b }); b -= ms[i].income - ms[i].expense; }
    const lo = Math.min(...out.map((x) => x.v)), hi = Math.max(...out.map((x) => x.v)), span = hi - lo || 1;
    const W = 320, H = 120, P = 10;
    const pts = out.map((x, i) => [P + (i * (W - 2 * P)) / (out.length - 1 || 1), 10 + ((hi - x.v) / span) * (H - 24)]);
    let line = '';
    pts.forEach((q, i) => { if (!i) line = `M${q[0]} ${q[1]}`; else { const a = pts[i - 1], mx = (a[0] + q[0]) / 2; line += `C${mx} ${a[1]} ${mx} ${q[1]} ${q[0]} ${q[1]}`; } });
    const first = out[0].v, ch = first ? ((d.total - first) / Math.abs(first)) * 100 : 0;
    // процент считается от баланса на конец первого месяца графика — так и подписываем
    const mi = MONTHS_SHORT.findIndex((x) => x.toLowerCase() === ms[0].label?.toLowerCase());
    const from = _t('с конца {a}', { a: mi >= 0 ? MONTHS_GEN[mi] : ms[0].label });
    return { out, pts, line, area: `${line}L${pts.at(-1)[0]} ${H}L${pts[0][0]} ${H}Z`, W, H, ch, from, first };
  });
  const envMax = $derived(Math.max(1, ...envFull.map((e) => e.balance)));
  const k = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + 'k' : String(Math.round(v)));
  // рядом с логотипом monobank слово «Monobank» лишнее: «Monobank BLACK» → «Black» (название счёта в базе не меняется)
  const cardName = (n) => (n.replace(/^\s*monobank\s*/i, '') || n).replace(/\p{Lu}{2,}/gu, (w) => w[0] + w.slice(1).toLowerCase());
</script>

<section>
  <div class="head rise">
    <div>
      <div class="d">{_t('Счета и конверты')}</div>
      <h1 class="large-title">{_t('Счета')}</h1>
    </div>
    {#if view.desktop}
      <div class="hb">
        <button class="btn" onclick={() => openNewOp(null, { type: 'TRANSFER' })}><Icon name="swap" size={16} />{_t('Перевод')}</button>
        <button class="btn gold" onclick={openNew}>+ {_t('Счёт')}</button>
      </div>
    {:else}
    <button class="plus" aria-label={_t('Новый счёт')} onclick={(e) => flyOpen(e, openNew)}><Icon name="plus" size={20} /></button>
    {/if}
  </div>

  {#if err}
    <p class="msg">{err}</p>
  {:else if !d}
    <p class="msg">{_t('Загружаю…')}</p>
  {:else if view.desktop}
    <!-- компьютер: по утверждённому макету — баланс и график, карты плитками, конверты карточками -->
    <div class="top2">
      <div class="rise tb" style="--i:1"><BalanceDetail total={d.total} delta={d.delta} pct={d.pct} cardCash={d.cardCashTotal} envs={d.envsTotal} debt={debtSum} at={d.at} /></div>
      {#if hist}
        <div class="lux hc rise" style="--i:2">
          <div class="lh"><h3>{_t('Баланс за полгода')}</h3><span class:neg={hist.ch < 0} class="gd" title="{k(hist.first)} → {k(d.total)}">{hist.ch >= 0 ? '+' : '−'}{Math.abs(Math.round(hist.ch))}%<small>{hist.from}</small></span></div>
          <svg viewBox="0 0 {hist.W} {hist.H}" preserveAspectRatio="none" aria-label={_t('Баланс по месяцам')} role="img">
            <defs><linearGradient id="abg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8C277" stop-opacity=".35" /><stop offset="1" stop-color="#E8C277" stop-opacity="0" /></linearGradient></defs>
            <path d={hist.area} fill="url(#abg)" />
            <path d={hist.line} fill="none" stroke="#E8C277" stroke-width="2.4" vector-effect="non-scaling-stroke" />
          </svg>
          <div class="hm">{#each hist.out as x, i}<span class:on={i === hist.out.length - 1} title="{x.m}: {cash(x.v, 0)}">{x.m}</span>{/each}</div>
        </div>
      {/if}
    </div>

    <div class="sh rise" style="--i:3"><h2>{_t('Карты и наличные')}</h2><span>{cash(d.cardCashTotal)}</span></div>
    <div class="tiles rise" style="--i:3">
      {#each d.cards as c (c.id)}
        <button class="tile mono" class:white={/white|біл|бел/i.test(c.name)} onclick={() => openAcct({ id: c.id, name: c.name, kind: _t('Карта Monobank'), balance: c.balance, limit: c.limit })} use:longpress={(el) => menuCard(el, c.id)}>
          <span class="tt"><b>monobank</b><span>{cardName(c.name)}</span></span>
          <span class="tb2">{#if c.limit > 0}<small>{_t('лимит')} {cash(c.limit, 0)}</small>{/if}<span class="mid" class:neg={c.balance < 0}>{fmt(c.balance, 0)}<small>₴</small></span></span>
        </button>
      {/each}
      {#each boxes as c (c.id)}
        <button class="tile cashc" onclick={() => openAcct({ id: c.id, name: c.name, kind: /cash/i.test(c.name) ? _t('Наличные') : _t('Кошелёк'), balance: c.balance })} use:longpress={(el) => menuCash(el, c)}>
          <span class="tt"><b class="gd">{c.name}</b><span><Icon name={c.icon || (/cash/i.test(c.name) ? 'cash' : 'wallet')} size={16} /></span></span>
          <span class="tb2"><span class="mid" class:neg={c.balance < 0}>{fmt(c.balance, 0)}<small>₴</small></span></span>
        </button>
      {/each}
      {#if pair}<div class="pw"><WalletPair he={pair.he} she={pair.she} onmenu={(el, a) => menuCash(el, a)} /></div>{/if}
    </div>

    <!-- конверты: плитки размером с валютные, кольцо — доля от всех конвертов; общая сумма в заголовке -->
    <div class="sh2 rise" style="--i:4"><h2>{_t('Конверты')} <span class="gs">{cash(d.envsTotal, 0)}</span><button class="ib" aria-label={_t('Что в каком конверте')} onclick={() => (envInfo = true)}>i</button></h2><button class="lnk" onclick={openDist}>{_t('Разложить деньги')}</button></div>
    {#if envFull.length}
      <div class="g6 rise" style="--i:4">
        {#each envFull as e (e.id)}
          {@const sh = d.envsTotal > 0 ? Math.max(0, Math.round((e.balance / d.envsTotal) * 100)) : 0}
          <button class="ev" onclick={() => openAcct({ id: e.id, name: e.name, kind: _t('Конверт'), balance: e.balance })} use:longpress={(el) => menuEnv(el, e)}>
            <span class="top"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="rgba(232,194,119,.2)" stroke-width="3" /><circle class="ra" cx="12" cy="12" r="9.5" fill="none" stroke="#E8C277" stroke-width="3" stroke-linecap="round" pathLength="100" stroke-dasharray="{Math.max(3, sh)} 200" transform="rotate(-90 12 12)" /></svg><span class="tn">{e.name}</span></span>
            <span><b class:neg={e.balance < 0}>{cash(e.balance, 0)}</b><small>{sh}%</small></span>
          </button>
        {/each}
      </div>
    {:else}
      <p class="empty">{_t('Конвертов пока нет')}</p>
    {/if}
    {#if envEmpty.length}
      <button class="tg2" onclick={() => (emptyOpen = !emptyOpen)}>{emptyOpen ? _t('Скрыть пустые') : _t('Показать пустые · ') + envEmpty.length}</button>
      {#if emptyOpen}
        <div class="g6">
          {#each envEmpty as e (e.id)}
            <button class="ev z" onclick={() => openAcct({ id: e.id, name: e.name, kind: _t('Конверт'), balance: e.balance })} use:longpress={(el) => menuEnv(el, e)}>
              <span class="top"><span class="ei2"><Icon name={e.icon || envIcon(e.name)} size={14} /></span><span class="tn">{e.name}</span></span>
              <span><b>{cash(e.balance, 0)}</b><small>{_t('пусто')}</small></span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}

    <!-- валютные счета: монеты — зелёные доллары, синие евро; пустые приглушены -->
    {#if d.foreign.length}
      {@const fxSum = d.foreign.reduce((t, f) => t + (rates?.[f.currency] ? f.balance * rates[f.currency] : 0), 0)}
      {@const fxl = d.foreign.flatMap((f) => [...(f.list ?? [])].sort((x, y) => y.balance - x.balance || x.name.localeCompare(y.name)).map((a) => ({ ...a, cur: f.currency })))}
      <div class="sh2 fxh rise" style="--i:5"><h2>{_t('Валютные счета')}</h2><div class="rate">{#each d.foreign as f (f.currency)}{#if rates?.[f.currency]}<span>{CUR[f.currency] ?? f.currency} {fmt(rates[f.currency], 2)} ₴</span>{/if}{/each}{#if fxSum}<span class="tot">≈ {cash(Math.round(fxSum), 0)}</span>{/if}</div></div>
      <div class="g6 rise" style="--i:5">
        {#each fxl as a (a.id)}
          {@const z = Math.abs(a.balance) < 0.005}
          <button class="fx" class:eu={a.cur === 'EUR'} class:z onclick={() => openAcct({ id: a.id, name: a.name, kind: _t('Валютный счёт · ') + (a.cur === 'USD' ? _t('доллары') : a.cur === 'EUR' ? _t('евро') : a.cur), balance: a.balance, currency: a.cur })} use:longpress={(el) => menuCash(el, { ...a, currency: a.cur }, 'fx')}>
            <span class="top"><span class="coin">{CUR[a.cur] ?? a.cur[0]}</span><span class="tn">{a.name}</span></span>
            <span><b>{cash(a.balance, 2, a.cur)}</b><small>{z ? _t('пусто') : rates?.[a.cur] ? '≈ ' + cash(Math.round(a.balance * rates[a.cur]), 0) : ''}</small></span>
          </button>
        {/each}
      </div>
    {/if}

    <!-- долги и займы: одна строка — слева «Я должен», справа «Мне должны», между ними соотношение -->
    {#if debts.length || credits.length}
      <div class="sh2 fxh rise" style="--i:6"><h2>{_t('Долги и займы')}</h2><span>{_t('итог')} <b class:neg={creditSum - debtSum < 0} class:pos={creditSum - debtSum > 0}>{creditSum - debtSum < 0 ? '−' : creditSum - debtSum > 0 ? '+' : ''}{cash(Math.abs(Math.round(creditSum - debtSum)), 0)}</b></span></div>
      <div class="lux dbs rise" style="--i:6">
        <div class="dl">
          <span class="lb2"><i style:background="#FF8A7E"></i>{_t('Я должен')}</span><b class="neg">{debts.length ? '−' + cash(Math.round(debtSum), 0) : '0 ₴'}</b>
          <span class="pps">{#each debts as x (x.id)}<button class="pp" title={x.small || x.name} onclick={() => openAcct({ id: x.id, name: x.name, kind: _t('Долг'), balance: x.balance, currency: x.currency })} use:longpress={(el) => menuDebt(el, x)}><span class="av">{x.name.trim()[0]?.toUpperCase()}</span>{x.name} <b class="neg">{x.amount}</b></button>{/each}</span>
        </div>
        <div class="scl"><i style:flex={Math.max(debtSum, 0.0001)} style:background="linear-gradient(90deg,#B4574A,#FF9F93)"></i><i style:flex={Math.max(creditSum, 0.0001)} style:background="linear-gradient(90deg,#9BE3A6,#3F9A57)"></i></div>
        <div class="dl r">
          <span class="pps">{#each credits as x (x.id)}<button class="pp" title={x.small || x.name} onclick={() => openAcct({ id: x.id, name: x.name, kind: _t('Мне должны'), balance: x.balance, currency: x.currency })} use:longpress={(el) => menuCredit(el, x)}><span class="av">{x.name.trim()[0]?.toUpperCase()}</span>{x.name} <b class="pos">{x.amount}</b></button>{/each}</span>
          <b class="pos">{credits.length ? '+' + cash(Math.round(creditSum), 0) : '0 ₴'}</b><span class="lb2"><i style:background="#7ED08A"></i>{_t('Мне должны')}</span>
        </div>
      </div>
    {/if}
  {:else}
    <div class="rise" style="--i:1"><BalanceDetail total={d.total} delta={d.delta} pct={d.pct} cardCash={d.cardCashTotal} envs={d.envsTotal} debt={debtSum} at={d.at} /></div>

    <div class="cols">
    <div class="blk">
    <div class="sh rise" style="--i:2"><h2>{_t('Карты и наличные')}</h2><span>{cash(d.cardCashTotal)}</span></div>
    <div class="cd rise" style="--i:2">
      {#if d.cards.length}
        <AccRow icon="card" name="Monobank" sub={_t('на всех картах')} amount={cash(d.cardsTotal)} neg={d.cardsTotal < 0} top={false} onclick={toggleMono}>
          <span class="cp">{d.cards.length} {d.cards.length === 1 ? 'card' : 'cards'}<span class="ch" class:o={monoOpen}><Icon name="chevron" size={13} /></span></span>
        </AccRow>
        {#if monoOpen}
          <div class="sub">
            {#each d.cards as c, i (c.id)}
              <AccRow icon="card" indent name={c.name} sub={c.limit > 0 ? _t('кредитный лимит ') + cash(c.limit, 0) : ''} amount={cash(c.balance)} neg={c.balance < 0} top={true} onclick={() => openAcct({ id: c.id, name: c.name, kind: _t('Карта Monobank'), balance: c.balance, limit: c.limit })} onlong={(el) => menuCard(el, c.id)} />
            {/each}
          </div>
        {/if}
      {/if}
      {#each boxes as c, i (c.id)}
        <SwipeRow id={'ac' + c.id} rlabel={_t('Операция')} rconfirm={false} dlabel={_t('Перевод')} dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: c.id })} ondelete={() => openNewOp(null, { acc: c.id, type: 'TRANSFER' })}><AccRow icon={c.icon || (/cash/i.test(c.name) ? 'cash' : 'wallet')} name={c.name} amount={cash(c.balance)} neg={c.balance < 0} top={d.cards.length > 0 || i > 0} onclick={() => openAcct({ id: c.id, name: c.name, kind: /cash/i.test(c.name) ? _t('Наличные') : _t('Кошелёк'), balance: c.balance })} onlong={(el) => menuCash(el, c)} /></SwipeRow>
      {/each}
    </div>
    {#if pair}<div class="pw ph rise" style="--i:2"><WalletPair he={pair.he} she={pair.she} compact onmenu={(el, a) => menuCash(el, a)} /></div>{/if}

    </div>

    {#if debts.length}
      <div class="blk">
      <div class="sh rise" style="--i:3"><h2>{_t('Долги')}</h2></div>
      <div class="cd rise" style="--i:3">
        {#each debts as x, i (x.id)}
          <SwipeRow id={'ac' + x.id} rlabel={_t('Операция')} rconfirm={false} dlabel={_t('Перевод')} dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: x.id })} ondelete={() => openNewOp(null, { acc: x.id, type: 'TRANSFER' })}><AccRow icon={x.icon || 'user'} name={x.name} amount={x.amount} small={x.small} neg top={i > 0} onclick={() => openAcct({ id: x.id, name: x.name, kind: _t('Долг'), balance: x.balance, currency: x.currency })} onlong={(el) => menuDebt(el, x)} /></SwipeRow>
        {/each}
      </div>
      </div>
    {/if}

    {#if credits.length}
      <div class="blk">
      <div class="sh rise" style="--i:3"><h2>{_t('Мне должны')}</h2><span>{cash(creditSum, 0)}</span></div>
      <div class="cd rise" style="--i:3">
        {#each credits as x, i (x.id)}
          <SwipeRow id={'ac' + x.id} rlabel={_t('Мне вернули')} rconfirm={false} nodelete full onrepeat={() => back(x.id)}><AccRow icon={x.icon || 'user'} name={x.name} amount={x.amount} small={x.small} pos top={i > 0} onclick={() => openAcct({ id: x.id, name: x.name, kind: _t('Мне должны'), balance: x.balance, currency: x.currency })} onlong={(el) => menuCredit(el, x)} /></SwipeRow>
        {/each}
      </div>
      </div>
    {/if}

    <div class="blk">
    <div class="sh rise" style="--i:4"><h2 class="hi">{_t('Конверты')}<button class="ib" aria-label={_t('Что в каком конверте')} onclick={() => (envInfo = true)}>i</button></h2><span>{cash(d.envsTotal, 0)}</span></div>
    <div class="cd rise" style="--i:4">
      {#each envFull as e, i (e.id)}
        <SwipeRow id={'ac' + e.id} rlabel={_t('Операция')} rconfirm={false} dlabel={_t('Перевод')} dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: e.id })} ondelete={() => openNewOp(null, { acc: e.id, type: 'TRANSFER' })}><AccRow icon={e.icon || envIcon(e.name)} name={e.name} sub={d.envsTotal > 0 && e.balance > 0 ? Math.round((e.balance / d.envsTotal) * 100) + '%' : ''} amount={cash(e.balance, 0)} top={i > 0} onclick={() => openAcct({ id: e.id, name: e.name, kind: _t('Конверт'), balance: e.balance })} onlong={(el) => menuEnv(el, e)} /></SwipeRow>
      {/each}
      {#if envEmpty.length}
        <div class="ex" class:o={emptyOpen}>
          <div>
            {#each envEmpty as e, i (e.id)}
              <div class="exr" style="--d:{i * 35}ms"><SwipeRow id={'ac' + e.id} rlabel={_t('Операция')} rconfirm={false} dlabel={_t('Перевод')} dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: e.id })} ondelete={() => openNewOp(null, { acc: e.id, type: 'TRANSFER' })}><AccRow icon={e.icon || envIcon(e.name)} name={e.name} amount={cash(e.balance, 0)} dim top={envFull.length > 0 || i > 0} onclick={() => openAcct({ id: e.id, name: e.name, kind: _t('Конверт'), balance: e.balance })} onlong={(el) => menuEnv(el, e)} /></SwipeRow></div>
            {/each}
          </div>
        </div>
        <button class="tg" class:t={envFull.length > 0 || emptyOpen} class:o={emptyOpen} onclick={() => (emptyOpen = !emptyOpen)}>
          <span>{emptyOpen ? _t('Скрыть пустые') : _t('Показать пустые · ') + envEmpty.length}</span><span class="tc"><Icon name="chevron" size={16} /></span>
        </button>
      {:else if !envFull.length}
        <p class="empty">{_t('Конвертов пока нет')}</p>
      {/if}
    </div>
    </div>

    {#if d.foreign.length}
      {@const fxSum = d.foreign.reduce((t, f) => t + (rates?.[f.currency] ? f.balance * rates[f.currency] : 0), 0)}
      <div class="blk">
      <div class="sh rise" style="--i:5"><h2>{_t('Валютные счета')}</h2><span>{fxSum ? '≈ ' + cash(Math.round(fxSum), 0) : ''}</span></div>
      <div class="cd rise" style="--i:5">
        {#each d.foreign as f, gi (f.currency)}
          <div class="cap" class:t={gi > 0}><span>{f.currency === 'USD' ? _t('Доллары') : f.currency === 'EUR' ? _t('Евро') : f.currency}</span>{#if rates?.[f.currency]}<small>≈ {cash(Math.round(f.balance * rates[f.currency]), 0)}</small>{/if}</div>
          {#each [...(f.list ?? [])].sort((x, y) => y.balance - x.balance || x.name.localeCompare(y.name)) as a, i (a.id)}
            <SwipeRow id={'ac' + a.id} rlabel={_t('Операция')} rconfirm={false} dlabel={_t('Перевод')} dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: a.id })} ondelete={() => openNewOp(null, { acc: a.id, type: 'TRANSFER' })}><AccRow icon={a.icon && a.icon !== 'coin' ? a.icon : f.currency === 'EUR' ? 'euro' : 'dollar'} name={a.name} amount={cash(a.balance, 2, f.currency)} dim={Math.abs(a.balance) < 0.005} top={i > 0} onclick={() => openAcct({ id: a.id, name: a.name, kind: _t('Валютный счёт · ') + (f.currency === 'USD' ? _t('доллары') : f.currency === 'EUR' ? _t('евро') : f.currency), balance: a.balance, currency: f.currency })} onlong={(el) => menuCash(el, { ...a, currency: f.currency }, 'fx')} /></SwipeRow>
          {/each}
        {/each}
      </div>
      </div>
    {/if}
    </div>
  {/if}
</section>

<EnvInfo open={envInfo} onclose={() => (envInfo = false)} envs={[...envFull, ...envEmpty]} />

<style>
  .ib { width: 22px; height: 22px; margin-left: 10px; border-radius: 50%; display: inline-grid; place-items: center; vertical-align: 2px; font: italic 700 13px Georgia, serif; color: #1a150d; background: linear-gradient(160deg, #F6E3A1, #D9B24C); box-shadow: 0 0 0 4px rgba(232,194,119,.16), 0 0 12px rgba(232,194,119,.45); border: 0; padding: 0; cursor: pointer; letter-spacing: 0; }
  .hi { display: flex; align-items: center; }
  section { padding: 0 16px calc(110px + var(--safe-b)); }
  .head { display: flex; justify-content: space-between; align-items: flex-end; padding: calc(env(safe-area-inset-top, 0px) + 33px) 4px 14px; }
  .d { font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
  .plus { width: 44px; height: 44px; display: grid; place-items: center; }
  .plus :global(svg) { width: 36px !important; height: 36px !important; padding: 8px; box-sizing: border-box; border-radius: 50%; color: #fff; background: linear-gradient(160deg, #EBC77A, #B8862C); }
  .sh { display: flex; justify-content: space-between; align-items: baseline; margin: 24px 4px 8px; }
  .sh h2 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: .35px; }
  .sh span { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .cd { background: var(--card); border-radius: 20px; box-shadow: var(--shadow); overflow: hidden; }
  .msg { text-align: center; color: var(--muted); padding: 40px 0; }
  .empty { margin: 0; padding: 16px; text-align: center; color: var(--muted); }
  .cp { display: inline-flex; align-items: center; gap: 3px; margin-left: 8px; padding: 1px 6px 1px 9px; border-radius: 99px; font-size: 11.5px; font-weight: 600; color: var(--gold); background: var(--gold-soft); vertical-align: 1px; }
  .ch { display: inline-grid; transition: transform .2s ease; }
  .ch.o { transform: rotate(180deg); }
  .cap { position: relative; display: flex; justify-content: space-between; align-items: baseline; padding: 12px 14px 2px; font-size: 13px; color: var(--muted); }
  .cap.t::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: .5px; background: var(--line); }
  .ex { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .45s cubic-bezier(.32, .72, 0, 1); }
  .ex.o { grid-template-rows: 1fr; }
  .ex > div { overflow: hidden; min-height: 0; }
  .exr { opacity: 0; transform: translateY(-6px); transition: opacity .3s, transform .4s cubic-bezier(.32, .72, 0, 1); }
  .ex.o .exr { opacity: 1; transform: none; transition-delay: var(--d); }
  .tg { position: relative; display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; height: 44px; font-size: 14px; font-weight: 500; color: var(--gold); -webkit-tap-highlight-color: transparent; }
  .tg.t::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: .5px; background: var(--line); }
  .tc { display: inline-grid; transition: transform .35s cubic-bezier(.32, .72, 0, 1); }
  .tg.o .tc { transform: rotate(180deg); }
  @media (prefers-reduced-motion: reduce) { .ex, .exr, .tc { transition: none; } }
  /* компьютер: разделы в две колонки, каждый раздел целиком в своей колонке */
  /* компьютер, по макету */
  .hb { display: flex; gap: 10px; }
  .btn { display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; font-weight: 500; white-space: nowrap;
    background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); color: #F4EEDD; }
  .btn :global(svg) { color: #E8C277; }
  .btn.gold { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; font-weight: 700; box-shadow: 0 6px 20px -6px rgba(232,194,119,.6), inset 0 1px 0 rgba(255,255,255,.6); }
  .neg { color: #FF8A7E !important; } .pos { color: #7ED08A !important; } .gd { color: #E8C277; }
  .top2 { display: flex; gap: 18px; align-items: stretch; }
  .top2 .tb { flex: 2 1 0; min-width: 0; } .top2 .tb > :global(*) { height: 100%; }
  .lux { position: relative; border-radius: 26px; color: #F4EEDD; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); }
  .hc { flex: 1 1 0; min-width: 0; padding: 18px 20px 14px; display: flex; flex-direction: column; }
  .lh .gd small { margin-left: 5px; font-weight: 400; color: #9A917B; }
  .lh { display: flex; align-items: baseline; gap: 10px; } .lh h3 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; } .lh span { font-size: 13px; font-weight: 600; }
  .hc svg { flex: 1; width: 100%; min-height: 100px; margin-top: 10px; display: block; }
  .hm { display: flex; justify-content: space-between; margin-top: 6px; font-size: 12.5px; color: #9A917B; } .hm .on { color: #F6E3A1; font-weight: 600; }
  .pw { grid-column: span 2; }
  .pw.ph { margin-top: 10px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
  .tile { height: 116px; border-radius: 20px; padding: 14px 16px; display: flex; flex-direction: column; justify-content: space-between; text-align: left; color: #F4EEDD; transition: transform .15s, box-shadow .2s; }
  .tile:hover { transform: translateY(-2px); }
  .tile.mono { background: linear-gradient(135deg, #2c2c2e, #0a0a0a); box-shadow: inset 0 0 0 .5px rgba(255,255,255,.18), 0 10px 24px -12px rgba(0,0,0,.8); }
  .tile.mono.white { background: linear-gradient(135deg, #f4f4f6, #cfcfd4); color: #111; } .tile.mono.white .tt span, .tile.mono.white small { color: #555; } .tile.mono.white .mid small { color: #8A6212; }
  .tile.cashc { background: linear-gradient(135deg, #3a2f17, #16130B); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.4); }
  .tile:hover { box-shadow: inset 0 0 0 .5px rgba(255,255,255,.18), 0 0 0 1.5px rgba(232,194,119,.7), 0 10px 24px -10px rgba(232,194,119,.45); }
  .tt { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-width: 0; font-size: 13px; } .tt span { color: #9A917B; display: inline-flex; }
  .tile.mono .tt { justify-content: flex-start; align-items: baseline; } .tile.mono .tt b { flex: none; } .tile.mono .tt span { display: block; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tb2 { display: flex; flex-direction: column; gap: 2px; } .tb2 small { font-size: 12.5px; color: #9A917B; }
  .mid { font-size: 28px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; } .mid small { font-size: .5em; color: #E8C277; margin-left: .1em; }
  .lnk { color: var(--gold); font-size: 13px; }
  .envs { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; }
  .env { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; text-align: left; transition: transform .15s, box-shadow .2s; }
  .env:hover { transform: translateY(-2px); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.6), 0 18px 40px rgba(184,134,44,.1); }
  .env.dimmed { opacity: .6; }
  .er { position: relative; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .er svg { flex: none; }
  .er .ei { position: absolute; left: 0; top: 0; width: 44px; height: 44px; display: grid; place-items: center; color: #E8C277; }
  .env.dimmed .er .ei { position: static; width: 34px; height: 34px; border-radius: 50%; background: rgba(240,203,130,.16); }
  .er b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .eb { display: flex; align-items: baseline; justify-content: space-between; } .eb b { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; } .eb small { font-size: 12.5px; color: #9A917B; }
  .tg2 { margin-top: 10px; font-size: 14px; font-weight: 500; color: var(--gold); }
  /* компьютер, макет «Счета v2»: конверты и валюта плитками по 6 в ряд, долги одной строкой */
  .sh2 { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 22px 4px 10px; }
  .sh2 h2 { margin: 0; font-size: 17px; font-weight: 600; white-space: nowrap; }
  .sh2 .gs { font-size: 17px; color: #E8C277; margin-left: 8px; font-variant-numeric: tabular-nums; }
  .sh2 > span { font-size: 13px; color: #9A917B; white-space: nowrap; } .sh2 > span b { font-size: 14px; }
  .sh2 .lnk { font-size: 14px; color: #E8C277; }
  .fxh { margin-top: 26px; }
  .g6 { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
  .ev, .fx { position: relative; height: 112px; border-radius: 20px; padding: 13px 15px; display: flex; flex-direction: column; justify-content: space-between; text-align: left; color: #F4EEDD; overflow: hidden; min-width: 0; transition: transform .15s, box-shadow .2s; }
  .ev { background: linear-gradient(160deg, #1d1810, #0b0b0b 70%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.3), 0 12px 26px -18px rgba(232,194,119,.45); }
  .ev:hover { box-shadow: inset 0 0 0 1px rgba(232,194,119,.6), 0 12px 26px -16px rgba(232,194,119,.55); transform: translateY(-2px); }
  .ev.z { opacity: .55; }
  .top { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 13px; font-weight: 600; color: #e6dfca; }
  .top svg { flex: none; }
  .tn { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ei2 { width: 24px; height: 24px; flex: none; border-radius: 50%; display: grid; place-items: center; color: #E8C277; background: rgba(232,194,119,.14); }
  .ev b, .fx b { display: block; font-size: 22px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .ev small, .fx small { display: block; font-size: 12px; color: #9A917B; white-space: nowrap; }
  .ra { animation: rdr 1.1s cubic-bezier(.2,.8,.2,1) .2s both; }
  /* кольцо растёт через сдвиг штриха: анимация самого stroke-dasharray в Safari оставляла все кольца одинаковыми */
  @keyframes rdr { from { stroke-dashoffset: 100; } }
  .fx { background: linear-gradient(160deg, #16201a, #0b0d0b 70%); box-shadow: inset 0 0 0 .5px rgba(126,208,138,.32), 0 12px 26px -18px rgba(126,208,138,.5); }
  .fx.eu { background: linear-gradient(160deg, #141a24, #0b0b0d 70%); box-shadow: inset 0 0 0 .5px rgba(140,170,230,.32), 0 12px 26px -18px rgba(140,170,230,.45); }
  .fx.z { opacity: .55; }
  .fx:hover { transform: translateY(-2px); }
  .fx::after { content: ""; position: absolute; right: -30px; top: -30px; width: 110px; height: 110px; border-radius: 50%; background: radial-gradient(circle, rgba(126,208,138,.18), transparent 66%); pointer-events: none; }
  .fx.eu::after { background: radial-gradient(circle, rgba(140,170,230,.18), transparent 66%); }
  .coin { width: 24px; height: 24px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 800; color: #0e1a10; background: radial-gradient(circle at 35% 30%, #d8f5dc, #7ED08A 55%, #3F9A57); box-shadow: 0 0 10px rgba(126,208,138,.45); }
  .eu .coin { color: #0e1220; background: radial-gradient(circle at 35% 30%, #e3ecff, #9DB6EA 55%, #5A75B8); box-shadow: 0 0 10px rgba(140,170,230,.45); }
  .rate { display: flex; gap: 8px; align-items: center; }
  .rate span { padding: 3px 10px; border-radius: 99px; font-size: 12px; background: rgba(255,255,255,.06); color: #cfc8b3; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .rate .tot { color: #F4EEDD; }
  .dbs { display: grid; grid-template-columns: minmax(0, 1fr) minmax(120px, 220px) minmax(0, 1fr); align-items: center; gap: 22px; padding: 14px 22px; }
  .dl { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .dl.r { justify-content: flex-end; }
  .dl > b { font-size: 20px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .lb2 { display: flex; align-items: center; gap: 7px; font-size: 13px; color: #9A917B; white-space: nowrap; }
  .lb2 i { width: 7px; height: 7px; border-radius: 50%; }
  .pps { display: flex; gap: 8px; min-width: 0; overflow: hidden; }
  .pp { flex: none; display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px 4px 4px; border-radius: 99px; background: rgba(255,255,255,.05); box-shadow: inset 0 0 0 .5px rgba(255,255,255,.08); font-size: 13px; color: #F4EEDD; white-space: nowrap; transition: box-shadow .2s; }
  .pp:hover { box-shadow: inset 0 0 0 .5px rgba(232,194,119,.6); }
  .pp .av { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #1a150d; background: linear-gradient(160deg, #EBC77A, #B8862C); }
  .pp b { font-size: 13px; }
  .scl { height: 8px; display: flex; gap: 3px; }
  .scl i { border-radius: 99px; transform-origin: center; animation: sgx 1s cubic-bezier(.2,.8,.2,1) .2s both; }
  @keyframes sgx { from { transform: scaleX(0); } }
  @media (max-width: 1279px) {
    .g6 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .dbs { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 22px; }
    .scl { grid-column: 1 / -1; grid-row: 2; }
    .dl .lb2 { display: none; }
  }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 0 18px; align-items: start; }
  @media (max-width: 1279px) { .top2 .tb { flex-grow: 1.5; } .hm { font-size: 11.5px; } }
  @media (min-width: 1024px) {
    .cols { columns: 2; column-gap: 24px; }
    .blk { break-inside: avoid; padding-top: 1px; }
    .blk .sh { margin-top: 22px; }
  }
</style>
