<script>
  import { _t } from '../lib/i18n.js';
  // Из чего сложилась сумма: список операций ячейки отчёта; клик открывает карточку операции
  import Sheet from '../lib/Sheet.svelte';
  import OpAvatar from '../lib/OpAvatar.svelte';
  import { put, peek } from '../lib/cache.svelte.js';
  import { openOp } from '../lib/opcard.svelte.js';
  import { cash } from '../lib/format.js';
  import { dayKey, ruDate } from '../lib/report.js';

  import { dr } from './drill.svelte.js';
  const drill = $derived(dr.drill);
  const KEY = 'books.ops';
  let list = $derived(drill ? [...drill.ops].sort((a, b) => (a.date < b.date ? 1 : -1)) : []);
  let total = $derived(list.reduce((s, o) => s + Math.abs(o.part ?? o.amount), 0));
  function show(o) {
    put(KEY, { ops: [...new Map(list.map((x) => [x.id, x])).values()] });
    openOp(peek(KEY).ops.find((x) => x.id === o.id), KEY);
  }
</script>

<Sheet open={!!drill} onclose={() => (dr.drill = null)} title={drill?.title ?? ''} sub={drill ? `${list.length} ${list.length % 10 === 1 && list.length % 100 !== 11 ? _t('операция') : [2, 3, 4].includes(list.length % 10) && ![12, 13, 14].includes(list.length % 100) ? _t('операции') : _t('операций')} · ${cash(total, 0)}` : ''} z={57} fit>
  <div class="cd">
    {#each list as o, i (o.id + ':' + i)}
      <button class="op" class:top={i > 0} onclick={() => show(o)}>
        <OpAvatar icon={o.icon || 'tag'} size={34} name={o.splits ? '' : o.name} cur={o.cur} />
        <span class="nm"><b>{o.name || o.note || _t('Операция')}</b><small>{ruDate(dayKey(o.date))} · {o.cat}{o.acc ? ' · ' + o.acc : ''}</small></span>
        <span class="am" class:pos={(o.part ?? 0) > 0 && drill?.signed}>{drill?.signed ? ((o.part ?? 0) >= 0 ? '+' : '−') : ''}{cash(Math.abs(o.part ?? o.amount), 2).replace('−', '')}</span>
      </button>
    {:else}
      <p class="mu">{_t('Операций нет')}</p>
    {/each}
  </div>
</Sheet>

<style>
  .cd { background: var(--card); border-radius: 18px; overflow: hidden; }
  .op { position: relative; display: flex; align-items: center; gap: 11px; width: 100%; padding: 9px 14px; text-align: left; transition: background .15s; }
  .op:hover { background: rgba(232, 194, 119, .07); }
  .op.top::before { content: ""; position: absolute; top: 0; left: 59px; right: 0; height: .5px; background: var(--line); }
  .nm { flex: 1; min-width: 0; }
  .nm b { display: block; font-size: 14.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm small { display: block; font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .am { font-size: 14.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pos { color: var(--pos); }
  .mu { text-align: center; color: var(--muted); padding: 20px; }
</style>
