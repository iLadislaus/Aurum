<script>
  import { _t, plural } from './i18n.js';
  import { untrack } from 'svelte';
  import { da, closeDelete } from './delacct.svelte.js';
  import { countAccountOps, deleteAccount, loadAccounts } from './data.js';
  import { peek, refresh } from './cache.svelte.js';
  import { cash } from './format.js';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  let n = $state(null), cands = $state([]), to = $state(null), busy = $state(false), err = $state(''), done = $state('');
  const a = $derived(da.acc);
  // окно перезапускается только при открытии другого счёта; фоновые обновления кэша его не трогают
  const key = $derived(da.open && da.acc ? da.acc.id : null);
  const word = (k) => plural(k, 'операция', 'операции', 'операций');

  // куда можно перенести: любой свой счёт той же валюты (Cash, Wallet, конверты); Monobank и долги не попадают
  function pool(acc) {
    const d = peek('accounts');
    if (!d) return [];
    let l;
    if (acc.kind === 'debt') l = (acc.balance > 0 ? d.credits ?? [] : d.debts).filter((x) => x.currency === acc.currency);
    else if (acc.kind === 'fx') l = d.foreign.find((f) => f.currency === acc.currency)?.list ?? [];
    else l = [...d.cashes, ...d.envs];
    return l.filter((x) => x.id !== acc.id);
  }

  $effect(() => {
    const id = key;
    if (id == null) return;
    untrack(() => {
      to = null; busy = false; err = ''; done = ''; n = null;
      cands = pool(da.acc);
      countAccountOps(id).then((k) => { if (key === id) n = k; }).catch((e) => { err = e.message || _t('Не удалось получить операции'); });
    });
  });

  async function go() {
    if (busy || n == null) return;
    if (n > 0 && !to) { err = _t('Выберите счёт для переноса'); return; }
    busy = true; err = '';
    try {
      const name = cands.find((x) => x.id === to)?.name ?? '';
      await deleteAccount(a.id, n > 0 ? to : null);
      done = n > 0 ? _t('{a} {b} перенесено в {c}', { a: n, b: word(n), c: name }) : _t('Счёт удалён');
      refresh('accounts', loadAccounts, true).catch(() => {});
      setTimeout(closeDelete, 1100);
    } catch (e) { err = e.message || _t('Не удалось удалить счёт'); busy = false; }
  }
</script>

<Sheet open={da.open} onclose={closeDelete} fit minh="70%" title={a ? _t('Удалить «{a}»', { a: a.name }) : _t('Удалить счёт')} z={57}>
  <div class="bd">
    {#if done}
      <div class="ok"><span class="ck"><Icon name="check" size={26} /></span><b>{done}</b></div>
    {:else}
      <div class="sb">
        {#if n == null}{_t('Считаю операции…')}
        {:else if n === 0}{_t('Операций на этом счёте нет. Счёт будет удалён.')}
        {:else if !cands.length}{_t('На счёте')} {n} {word(n)}, {_t('а подходящего счёта для переноса нет. Сначала создайте другой счёт той же валюты.')}
        {:else}{_t('На счёте')} {n} {word(n)}. {_t('Выберите, куда их перенести')}{a?.balance ? _t(': остаток {a} перейдёт вместе с ними', { a: cash(a.balance) }) : ''}.{/if}
      </div>
      {#if n !== 0 && cands.length}
        <div class="lb">{_t('Перенести на')}</div>
        <div class="ls" role="listbox">
          {#each cands as x (x.id)}
            <button class="op" class:s={to === x.id} onclick={() => { to = x.id; err = ''; }}>
              <span class="ci"><Icon name={x.icon || 'wallet'} size={17} /></span>
              <span class="nm">{x.name}</span>
              <span class="rd"><Icon name="check" size={13} /></span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
    {#if err}<p class="er">{err}</p>{/if}
  </div>
  {#snippet footer()}
    {#if !done}
      <button class="go" class:r={n === 0 || to} disabled={busy || n == null || (n > 0 && !cands.length)} onclick={go}>{busy ? _t('Удаляю…') : n === 0 ? _t('Удалить') : _t('Перенести и удалить')}</button>
    {/if}
  {/snippet}
</Sheet>

<style>
  .bd { padding: 0 2px; }
  .sb { margin: 2px 8px 10px; text-align: center; font-size: 13px; line-height: 1.45; color: var(--muted); }
  .ls { display: grid; max-height: calc(70dvh - 250px); overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 2px 2px 4px; scrollbar-width: none; }
  .ls::-webkit-scrollbar { display: none; }
  .lb { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin: 8px 4px 6px; }
  .op { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: var(--card); border-radius: 14px; padding: 8px 12px; margin-bottom: 6px; box-shadow: var(--shadow); transition: box-shadow .25s; }
  .op.s { box-shadow: 0 0 0 1.5px #C9A24A; }
  .ci { width: 32px; height: 32px; border-radius: 50%; flex: none; display: grid; place-items: center; color: #fff; background: linear-gradient(160deg, #EBC77A, #B8862C); }
  .nm { flex: 1; min-width: 0; font-size: 15px; font-weight: 500; }
  .rd { width: 20px; height: 20px; border-radius: 50%; flex: none; display: grid; place-items: center; color: transparent; box-shadow: inset 0 0 0 1.5px var(--line); transition: all .25s; }
  .op.s .rd { color: #fff; background: #C9A24A; box-shadow: none; }
  .ok { display: grid; justify-items: center; gap: 10px; padding: 14px 0 6px; font-size: 14px; text-align: center; }
  .ck { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: #C9A24A; animation: pop .45s cubic-bezier(.2, .9, .25, 1.3); }
  @keyframes pop { from { transform: scale(.4); } to { transform: none; } }
  .er { margin: 8px 4px 0; text-align: center; font-size: 13px; color: var(--neg); }
  .go { flex: none; margin: 6px 12px calc(14px + var(--safe-b)); height: 46px; border-radius: 23px; font-size: 16px; font-weight: 600; color: var(--muted); background: var(--fill); transition: all .3s; }
  .go.r { color: #fff; background: #D6504F; }
  .go:disabled { opacity: .6; }
</style>
