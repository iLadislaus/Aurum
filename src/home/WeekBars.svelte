<script>
  import { _t } from '../lib/i18n.js';
  // Средние траты по дням недели за последние 12 недель (только на компьютере)
  import { fmt } from '../lib/format.js';
  let { week = [], shown, compact = false } = $props();
  const DAYS = [_t('Пн'), _t('Вт'), _t('Ср'), _t('Чт'), _t('Пт'), _t('Сб'), _t('Вс')];
  const FULL = [_t('понедельник'), _t('вторник'), _t('среда'), _t('четверг'), _t('пятница'), _t('суббота'), _t('воскресенье')];
  const max = $derived(Math.max(1, ...week));
  const peak = $derived(week.indexOf(Math.max(...week)));
  const k = (v) => (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',').replace(',0', '') + 'k' : String(v));
</script>

<div class="cd" class:in={shown} class:cp={compact}>
  <div class="bars">
    {#each week as v, i}
      <div class="b" title={_t('{a}: {b} ₴ в среднем', { a: DAYS[i], b: fmt(v) })}>
        <span class="v" class:on={i === peak}>{k(v)}</span>
        <div class="col"><i class:on={i === peak} style:height="{(v / max) * 100}%" style:transition-delay="{i * 50}ms"></i></div>
        <span class="d" class:on={i === peak}>{DAYS[i]}</span>
      </div>
    {/each}
  </div>
  {#if max > 1 && !compact}<p class="nt">{_t('Самый дорогой день')} — {FULL[peak]}: {fmt(week[peak])} ₴ {_t('в среднем')}</p>{/if}
</div>

<style>
  .cd { height: 100%; display: flex; flex-direction: column; gap: 14px; padding: 20px; border-radius: 26px; color: #F4EEDD;
    background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); }
  .bars { flex: 1; min-height: 170px; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px; }
  .b { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .col { flex: 1; width: 100%; display: flex; align-items: flex-end; }
  .col i { display: block; width: 100%; min-height: 4px; border-radius: 8px; background: linear-gradient(180deg, rgba(232,194,119,.55), rgba(232,194,119,.15));
    transform: scaleY(0); transform-origin: bottom; transition: transform .9s cubic-bezier(.2,.9,.3,1); }
  .cd.in .col i { transform: none; }
  .col i.on { background: linear-gradient(180deg, #F6E3A1, #B8892B); box-shadow: 0 0 16px rgba(232,194,119,.35); }
  .v { font-size: 12px; color: #a99366; font-variant-numeric: tabular-nums; white-space: nowrap; } .v.on { color: #F6E3A1; font-weight: 600; }
  .d { font-size: 12.5px; color: #9A917B; } .d.on { color: #F6E3A1; font-weight: 600; }
  .nt { margin: 0; font-size: 12.5px; color: #9A917B; }
  /* компактный вид на Главной: только столбики, без своей подложки */
  .cp { padding: 0; gap: 0; border-radius: 0; background: none; box-shadow: none; }
  .cp .bars { min-height: 92px; gap: 8px; }
  .cp .b { gap: 4px; }
  .cp .col i { border-radius: 6px; }
  .cp .v { font-size: 10.5px; } .cp .d { font-size: 11px; }
</style>
