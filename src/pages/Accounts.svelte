<script>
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

  // Меню по долгому нажатию: «Новая операция» и «Перевод» открывают окно со счётом, с которого нажали; остальное подключим позже
  const op = (id) => ({ t: 'Новая операция', icon: 'plus', run: () => openNewOp(null, { acc: id }) });
  const tr = (id) => ({ t: 'Перевод', icon: 'swap', run: () => openNewOp(null, { acc: id, type: 'TRANSFER' }) });
  const ed = { t: 'Изменить', icon: 'pen' };
  const del = { t: 'Удалить', icon: 'trash', danger: true, sep: true };
  const menuCard = (el, id) => openCtx(el, [op(id), tr(id), ed, { t: 'Скрыть счёт', icon: 'eyeoff', sep: true }]);
  // «Изменить» у ручных счетов открывает окно с названием, значком и источником бюджета
  const edit = (a, kind) => ({ t: 'Изменить', icon: 'pen', run: () => openEdit({ id: a.id, name: a.name, icon: a.icon, src: a.src, kind }) });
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
    } catch (e) { if (!d) { err = e.message || 'Не удалось загрузить данные'; return; } }
    requestAnimationFrame(() => requestAnimationFrame(() => (shown = true)));
  });

  const CUR = { USD: '$', EUR: '€' };
  const uniq = (l) => [...new Set(l)];
  let envList = $derived(d ? d.envs : []);
  // пустые конверты прячутся под стрелкой, как в iOS
  const isEmpty = (e) => Math.abs(e.balance) < 0.005;
  let envFull = $derived(envList.filter((e) => !isEmpty(e)));
  let envEmpty = $derived(envList.filter(isEmpty));
  let emptyOpen = $state(false);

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
  const menuCredit = (el, a) => openCtx(el, [{ t: 'Мне вернули', icon: 'swap', run: () => back(a.id) }, edit(a, 'debt'), rm(a, 'debt')]);
  const date = new Date().toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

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
    return { out, pts, line, area: `${line}L${pts.at(-1)[0]} ${H}L${pts[0][0]} ${H}Z`, W, H, ch };
  });
  const envMax = $derived(Math.max(1, ...envFull.map((e) => e.balance)));
  const k = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + 'k' : String(Math.round(v)));
</script>

<section>
  <div class="head rise">
    <div>
      <div class="d">Счета и конверты</div>
      <h1 class="large-title">Счета</h1>
    </div>
    {#if view.desktop}
      <div class="hb">
        <button class="btn" onclick={() => openNewOp(null, { type: 'TRANSFER' })}><Icon name="swap" size={16} />Перевод</button>
        <button class="btn gold" onclick={openNew}>+ Счёт</button>
      </div>
    {:else}
    <button class="plus" aria-label="Новый счёт" onclick={(e) => flyOpen(e, openNew)}><Icon name="plus" size={20} /></button>
    {/if}
  </div>

  {#if err}
    <p class="msg">{err}</p>
  {:else if !d}
    <p class="msg">Загружаю…</p>
  {:else if view.desktop}
    <!-- компьютер: по утверждённому макету — баланс и график, карты плитками, конверты карточками -->
    <div class="top2">
      <div class="rise tb" style="--i:1"><BalanceDetail total={d.total} delta={d.delta} pct={d.pct} cardCash={d.cardCashTotal} envs={d.envsTotal} debt={debtSum} at={d.at} /></div>
      {#if hist}
        <div class="lux hc rise" style="--i:2">
          <div class="lh"><h3>Баланс за полгода</h3><span class:neg={hist.ch < 0} class="gd">{hist.ch >= 0 ? '+' : '−'}{Math.abs(Math.round(hist.ch))}%</span></div>
          <svg viewBox="0 0 {hist.W} {hist.H}" preserveAspectRatio="none" aria-label="Баланс по месяцам" role="img">
            <defs><linearGradient id="abg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8C277" stop-opacity=".35" /><stop offset="1" stop-color="#E8C277" stop-opacity="0" /></linearGradient></defs>
            <path d={hist.area} fill="url(#abg)" />
            <path d={hist.line} fill="none" stroke="#E8C277" stroke-width="2.4" vector-effect="non-scaling-stroke" />
          </svg>
          <div class="hm">{#each hist.out as x, i}<span class:on={i === hist.out.length - 1} title="{x.m}: {cash(x.v, 0)}">{x.m}</span>{/each}</div>
        </div>
      {/if}
    </div>

    <div class="sh rise" style="--i:3"><h2>Карта и наличные</h2><span>{cash(d.cardCashTotal)}</span></div>
    <div class="tiles rise" style="--i:3">
      {#each d.cards as c (c.id)}
        <button class="tile mono" class:white={/white|біл|бел/i.test(c.name)} onclick={() => openAcct({ id: c.id, name: c.name, kind: 'Карта Monobank', balance: c.balance, limit: c.limit })} use:longpress={(el) => menuCard(el, c.id)}>
          <span class="tt"><b>monobank</b><span>{c.name}</span></span>
          <span class="tb2">{#if c.limit > 0}<small>лимит {cash(c.limit, 0)}</small>{/if}<span class="mid" class:neg={c.balance < 0}>{fmt(c.balance, 0)}<small>₴</small></span></span>
        </button>
      {/each}
      {#each d.cashes as c (c.id)}
        <button class="tile cashc" onclick={() => openAcct({ id: c.id, name: c.name, kind: /cash/i.test(c.name) ? 'Наличные' : 'Кошелёк', balance: c.balance })} use:longpress={(el) => menuCash(el, c)}>
          <span class="tt"><b class="gd">{c.name}</b><span><Icon name={c.icon || (/cash/i.test(c.name) ? 'cash' : 'wallet')} size={16} /></span></span>
          <span class="tb2"><span class="mid" class:neg={c.balance < 0}>{fmt(c.balance, 0)}<small>₴</small></span></span>
        </button>
      {/each}
    </div>

    <div class="sh rise" style="--i:4"><h2>Конверты</h2><span>{cash(d.envsTotal, 0)} · <button class="lnk" onclick={openDist}>Разложить</button></span></div>
    {#if envFull.length}
      <div class="envs rise" style="--i:4">
        {#each envFull as e (e.id)}
          <button class="lux env" onclick={() => openAcct({ id: e.id, name: e.name, kind: 'Конверт', balance: e.balance })} use:longpress={(el) => menuEnv(el, e)}>
            <span class="er">
              <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="17" fill="none" stroke="rgba(232,194,119,.18)" stroke-width="5" /><circle cx="22" cy="22" r="17" fill="none" stroke="#E8C277" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="{Math.max(2, (e.balance / envMax) * 100)} 100" transform="rotate(-90 22 22)" /></svg>
              <span class="ei"><Icon name={e.icon || envIcon(e.name)} size={16} /></span>
              <b>{e.name}</b>
            </span>
            <span class="eb"><b class:neg={e.balance < 0}>{cash(e.balance, 0)}</b><small>{d.envsTotal > 0 ? Math.round((e.balance / d.envsTotal) * 100) + '%' : ''}</small></span>
          </button>
        {/each}
      </div>
    {:else}
      <p class="empty">Конвертов пока нет</p>
    {/if}
    {#if envEmpty.length}
      <button class="tg2" onclick={() => (emptyOpen = !emptyOpen)}>{emptyOpen ? 'Скрыть пустые' : 'Показать пустые · ' + envEmpty.length}</button>
      {#if emptyOpen}
        <div class="envs">
          {#each envEmpty as e (e.id)}
            <button class="lux env dimmed" onclick={() => openAcct({ id: e.id, name: e.name, kind: 'Конверт', balance: e.balance })} use:longpress={(el) => menuEnv(el, e)}>
              <span class="er"><span class="ei"><Icon name={e.icon || envIcon(e.name)} size={16} /></span><b>{e.name}</b></span>
              <span class="eb"><b>{cash(e.balance, 0)}</b></span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}

    {#if debts.length || credits.length || d.foreign.length}
      <div class="two">
        {#if debts.length}
          <div>
            <div class="sh"><h2>Долги</h2><span class="neg">{cash(-debtSum, 0)}</span></div>
            <div class="cd">{#each debts as x, i (x.id)}<AccRow icon={x.icon || 'user'} name={x.name} amount={x.amount} small={x.small} neg top={i > 0} onclick={() => openAcct({ id: x.id, name: x.name, kind: 'Долг', balance: x.balance })} onlong={(el) => menuDebt(el, x)} />{/each}</div>
          </div>
        {/if}
        {#if credits.length}
          <div>
            <div class="sh"><h2>Мне должны</h2><span class="pos">{cash(creditSum, 0)}</span></div>
            <div class="cd">{#each credits as x, i (x.id)}<AccRow icon={x.icon || 'user'} name={x.name} amount={x.amount} small={x.small} pos top={i > 0} onclick={() => openAcct({ id: x.id, name: x.name, kind: 'Мне должны', balance: x.balance })} onlong={(el) => menuCredit(el, x)} />{/each}</div>
          </div>
        {/if}
        {#if d.foreign.length}
          {@const fxSum = d.foreign.reduce((t, f) => t + (rates?.[f.currency] ? f.balance * rates[f.currency] : 0), 0)}
          <div>
            <div class="sh"><h2>Валютные счета</h2><span>{fxSum ? '≈ ' + cash(Math.round(fxSum), 0) : ''}</span></div>
            <div class="cd">
              {#each d.foreign as f, gi (f.currency)}
                <div class="cap" class:t={gi > 0}><span>{f.currency === 'USD' ? 'Доллары' : f.currency === 'EUR' ? 'Евро' : f.currency}</span>{#if rates?.[f.currency]}<small>≈ {cash(Math.round(f.balance * rates[f.currency]), 0)}</small>{/if}</div>
                {#each [...(f.list ?? [])].sort((x, y) => y.balance - x.balance || x.name.localeCompare(y.name)) as a, i (a.id)}
                  <AccRow icon={a.icon && a.icon !== 'coin' ? a.icon : f.currency === 'EUR' ? 'euro' : 'dollar'} name={a.name} amount={cash(a.balance, 2, f.currency)} dim={Math.abs(a.balance) < 0.005} top={i > 0} onclick={() => openAcct({ id: a.id, name: a.name, kind: 'Валютный счёт · ' + (f.currency === 'USD' ? 'доллары' : f.currency === 'EUR' ? 'евро' : f.currency), balance: a.balance, currency: f.currency })} onlong={(el) => menuCash(el, { ...a, currency: f.currency }, 'fx')} />
                {/each}
              {/each}
            </div>
          </div>
        {/if}
      </div>
    {/if}
  {:else}
    <div class="rise" style="--i:1"><BalanceDetail total={d.total} delta={d.delta} pct={d.pct} cardCash={d.cardCashTotal} envs={d.envsTotal} debt={debtSum} at={d.at} /></div>

    <div class="cols">
    <div class="blk">
    <div class="sh rise" style="--i:2"><h2>Карта и наличные</h2><span>{cash(d.cardCashTotal)}</span></div>
    <div class="cd rise" style="--i:2">
      {#if d.cards.length}
        <AccRow icon="card" name="Monobank" sub="на всех картах" amount={cash(d.cardsTotal)} neg={d.cardsTotal < 0} top={false} onclick={toggleMono}>
          <span class="cp">{d.cards.length} {d.cards.length === 1 ? 'card' : 'cards'}<span class="ch" class:o={monoOpen}><Icon name="chevron" size={13} /></span></span>
        </AccRow>
        {#if monoOpen}
          <div class="sub">
            {#each d.cards as c, i (c.id)}
              <AccRow icon="card" indent name={c.name} sub={c.limit > 0 ? 'кредитный лимит ' + cash(c.limit, 0) : ''} amount={cash(c.balance)} neg={c.balance < 0} top={true} onclick={() => openAcct({ id: c.id, name: c.name, kind: 'Карта Monobank', balance: c.balance, limit: c.limit })} onlong={(el) => menuCard(el, c.id)} />
            {/each}
          </div>
        {/if}
      {/if}
      {#each d.cashes as c, i (c.id)}
        <SwipeRow id={'ac' + c.id} rlabel="Операция" rconfirm={false} dlabel="Перевод" dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: c.id })} ondelete={() => openNewOp(null, { acc: c.id, type: 'TRANSFER' })}><AccRow icon={c.icon || (/cash/i.test(c.name) ? 'cash' : 'wallet')} name={c.name} amount={cash(c.balance)} neg={c.balance < 0} top={d.cards.length > 0 || i > 0} onclick={() => openAcct({ id: c.id, name: c.name, kind: /cash/i.test(c.name) ? 'Наличные' : 'Кошелёк', balance: c.balance })} onlong={(el) => menuCash(el, c)} /></SwipeRow>
      {/each}
    </div>

    </div>

    {#if debts.length}
      <div class="blk">
      <div class="sh rise" style="--i:3"><h2>Долги</h2></div>
      <div class="cd rise" style="--i:3">
        {#each debts as x, i (x.id)}
          <SwipeRow id={'ac' + x.id} rlabel="Операция" rconfirm={false} dlabel="Перевод" dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: x.id })} ondelete={() => openNewOp(null, { acc: x.id, type: 'TRANSFER' })}><AccRow icon={x.icon || 'user'} name={x.name} amount={x.amount} small={x.small} neg top={i > 0} onclick={() => openAcct({ id: x.id, name: x.name, kind: 'Долг', balance: x.balance })} onlong={(el) => menuDebt(el, x)} /></SwipeRow>
        {/each}
      </div>
      </div>
    {/if}

    {#if credits.length}
      <div class="blk">
      <div class="sh rise" style="--i:3"><h2>Мне должны</h2><span>{cash(creditSum, 0)}</span></div>
      <div class="cd rise" style="--i:3">
        {#each credits as x, i (x.id)}
          <SwipeRow id={'ac' + x.id} rlabel="Мне вернули" rconfirm={false} nodelete full onrepeat={() => back(x.id)}><AccRow icon={x.icon || 'user'} name={x.name} amount={x.amount} small={x.small} pos top={i > 0} onclick={() => openAcct({ id: x.id, name: x.name, kind: 'Мне должны', balance: x.balance })} onlong={(el) => menuCredit(el, x)} /></SwipeRow>
        {/each}
      </div>
      </div>
    {/if}

    <div class="blk">
    <div class="sh rise" style="--i:4"><h2>Конверты</h2><span>{cash(d.envsTotal, 0)}</span></div>
    <div class="cd rise" style="--i:4">
      {#each envFull as e, i (e.id)}
        <SwipeRow id={'ac' + e.id} rlabel="Операция" rconfirm={false} dlabel="Перевод" dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: e.id })} ondelete={() => openNewOp(null, { acc: e.id, type: 'TRANSFER' })}><AccRow icon={e.icon || envIcon(e.name)} name={e.name} amount={cash(e.balance, 0)} top={i > 0} onclick={() => openAcct({ id: e.id, name: e.name, kind: 'Конверт', balance: e.balance })} onlong={(el) => menuEnv(el, e)} /></SwipeRow>
      {/each}
      {#if envEmpty.length}
        <div class="ex" class:o={emptyOpen}>
          <div>
            {#each envEmpty as e, i (e.id)}
              <div class="exr" style="--d:{i * 35}ms"><SwipeRow id={'ac' + e.id} rlabel="Операция" rconfirm={false} dlabel="Перевод" dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: e.id })} ondelete={() => openNewOp(null, { acc: e.id, type: 'TRANSFER' })}><AccRow icon={e.icon || envIcon(e.name)} name={e.name} amount={cash(e.balance, 0)} dim top={envFull.length > 0 || i > 0} onclick={() => openAcct({ id: e.id, name: e.name, kind: 'Конверт', balance: e.balance })} onlong={(el) => menuEnv(el, e)} /></SwipeRow></div>
            {/each}
          </div>
        </div>
        <button class="tg" class:t={envFull.length > 0 || emptyOpen} class:o={emptyOpen} onclick={() => (emptyOpen = !emptyOpen)}>
          <span>{emptyOpen ? 'Скрыть пустые' : 'Показать пустые · ' + envEmpty.length}</span><span class="tc"><Icon name="chevron" size={16} /></span>
        </button>
      {:else if !envFull.length}
        <p class="empty">Конвертов пока нет</p>
      {/if}
    </div>
    </div>

    {#if d.foreign.length}
      {@const fxSum = d.foreign.reduce((t, f) => t + (rates?.[f.currency] ? f.balance * rates[f.currency] : 0), 0)}
      <div class="blk">
      <div class="sh rise" style="--i:5"><h2>Валютные счета</h2><span>{fxSum ? '≈ ' + cash(Math.round(fxSum), 0) : ''}</span></div>
      <div class="cd rise" style="--i:5">
        {#each d.foreign as f, gi (f.currency)}
          <div class="cap" class:t={gi > 0}><span>{f.currency === 'USD' ? 'Доллары' : f.currency === 'EUR' ? 'Евро' : f.currency}</span>{#if rates?.[f.currency]}<small>≈ {cash(Math.round(f.balance * rates[f.currency]), 0)}</small>{/if}</div>
          {#each [...(f.list ?? [])].sort((x, y) => y.balance - x.balance || x.name.localeCompare(y.name)) as a, i (a.id)}
            <SwipeRow id={'ac' + a.id} rlabel="Операция" rconfirm={false} dlabel="Перевод" dconfirm={false} dgold full onrepeat={() => openNewOp(null, { acc: a.id })} ondelete={() => openNewOp(null, { acc: a.id, type: 'TRANSFER' })}><AccRow icon={a.icon && a.icon !== 'coin' ? a.icon : f.currency === 'EUR' ? 'euro' : 'dollar'} name={a.name} amount={cash(a.balance, 2, f.currency)} dim={Math.abs(a.balance) < 0.005} top={i > 0} onclick={() => openAcct({ id: a.id, name: a.name, kind: 'Валютный счёт · ' + (f.currency === 'USD' ? 'доллары' : f.currency === 'EUR' ? 'евро' : f.currency), balance: a.balance, currency: f.currency })} onlong={(el) => menuCash(el, { ...a, currency: f.currency }, 'fx')} /></SwipeRow>
          {/each}
        {/each}
      </div>
      </div>
    {/if}
    </div>
  {/if}
</section>

<style>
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
  .lh { display: flex; align-items: baseline; gap: 10px; } .lh h3 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; } .lh span { font-size: 13px; font-weight: 600; }
  .hc svg { flex: 1; width: 100%; min-height: 100px; margin-top: 10px; display: block; }
  .hm { display: flex; justify-content: space-between; margin-top: 6px; font-size: 12.5px; color: #9A917B; } .hm .on { color: #F6E3A1; font-weight: 600; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
  .tile { height: 150px; border-radius: 20px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; text-align: left; color: #F4EEDD; transition: transform .15s, box-shadow .2s; }
  .tile:hover { transform: translateY(-2px); }
  .tile.mono { background: linear-gradient(135deg, #2c2c2e, #0a0a0a); box-shadow: inset 0 0 0 .5px rgba(255,255,255,.18), 0 10px 24px -12px rgba(0,0,0,.8); }
  .tile.mono.white { background: linear-gradient(135deg, #f4f4f6, #cfcfd4); color: #111; } .tile.mono.white .tt span, .tile.mono.white small { color: #555; } .tile.mono.white .mid small { color: #8A6212; }
  .tile.cashc { background: linear-gradient(135deg, #3a2f17, #16130B); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.4); }
  .tile:hover { box-shadow: inset 0 0 0 .5px rgba(255,255,255,.18), 0 0 0 1.5px rgba(232,194,119,.7), 0 10px 24px -10px rgba(232,194,119,.45); }
  .tt { display: flex; justify-content: space-between; align-items: center; font-size: 13px; } .tt span { color: #9A917B; display: inline-flex; }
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
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 0 18px; align-items: start; }
  @media (max-width: 1279px) { .top2 .tb { flex-grow: 1.5; } .hm { font-size: 11.5px; } }
  @media (min-width: 1024px) {
    .cols { columns: 2; column-gap: 24px; }
    .blk { break-inside: avoid; padding-top: 1px; }
    .blk .sh { margin-top: 22px; }
  }
</style>
