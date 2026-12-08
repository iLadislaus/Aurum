<script>
  import { _t } from './i18n.js';
  // Шапка плана на месяц: пончик «расходы от дохода», доход, обязательные, необязательные, остаток
  import { fmt } from './format.js';
  let { ring, label = _t('План'), wide = false } = $props();
  const r = $derived(ring);
  const verdict = $derived(
    !r.inc && !r.exp ? _t('План пока пустой: впиши доходы и расходы')
    : r.over ? _t('Перебор: расходы больше доходов на {a} ₴', { a: fmt(-r.rest) })
    : r.tone === 'warn' ? _t('Почти впритык: свободно всего {a} ₴', { a: fmt(r.rest) })
    : _t('В норме: обязательные — {a}% дохода, свободно {b} ₴', { a: r.mp, b: fmt(r.rest) }));
</script>

<div class="cd" class:wide>
  <i class="au"></i>
  <div class="top">
    <div class="dn">
      <div class="gl"></div>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="57" fill="none" stroke="rgba(232,194,119,.2)" stroke-width=".6" stroke-dasharray="1 3" />
        <circle cx="60" cy="60" r="45" fill="none" stroke="rgba(232,194,119,.12)" stroke-width="11" />
        <g transform="rotate(-90 60 60)">
          {#each r.arcs as a, i (i)}<circle class="arc" cx="60" cy="60" r="45" fill="none" pathLength="100" stroke-width="11" stroke-linecap="round" stroke={a.c} stroke-dasharray={a.da} stroke-dashoffset={a.off} />{/each}
        </g>
      </svg>
      <div class="ct"><b class={r.tone} class:lg={r.pct >= 100}>{r.pct}<small>%</small></b><span>{_t('от дохода')}</span></div>
    </div>
    <div class="kv">
      <div class="cap"><span class="dot"></span>{label}</div>
      <div class="row"><span class="t">{_t('Доходы')}</span><b>{fmt(r.inc)} ₴</b></div>
      <div class="row ln"><i style:background="#E8C277"></i><span>{_t('Обязательные')}</span><b>{fmt(r.mand)} ₴</b></div>
      <div class="row"><i style:background="#E07A3C"></i><span>{_t('Необязательные')}</span><b>{fmt(r.opt)} ₴</b></div>
      <div class="row ln"><i style:background={r.over ? '#FF8A7E' : '#7ED08A'}></i><span>{r.over ? _t('Перебор') : _t('Остаётся')}</span><b class:neg={r.over} class:pos={!r.over}>{r.over ? '−' : '+'}{fmt(Math.abs(r.rest))} ₴</b></div>
    </div>
  </div>
  <div class="mt">
    <div class="ml"><span>{_t('Расходы')} <b>{fmt(r.exp)} ₴</b></span><span>{_t('из дохода')} {fmt(r.inc)} ₴</span></div>
    <div class="meter"><i style:width="{r.mandW}%" style:background="#E8C277"></i><i class="o" style:left="{r.mandW}%" style:width="{r.optW}%"></i><u style:left="calc({r.limitW}% - 1px)"></u></div>
    <div class="vd {r.tone}">{verdict}</div>
  </div>
</div>

<style>
  .cd { position: relative; border-radius: 24px; overflow: hidden; color: #F4EEDD; padding: 16px 16px 14px; margin: 0 6px 4px;
    background: radial-gradient(120% 140% at 85% 0%, #2b2310, #101010 62%); box-shadow: 0 0 0 .5px rgba(232, 194, 119, .45), 0 12px 26px -16px rgba(232, 194, 119, .4), inset 0 1px 0 rgba(255, 232, 160, .35);
    animation: rise .5s cubic-bezier(.2, .8, .2, 1) both; }
  .cd.wide { margin: 0; padding: 20px; border-radius: 26px; }
  .au { position: absolute; right: -40px; top: -60px; width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .26), rgba(244, 190, 90, 0) 66%); animation: br 6s ease-in-out infinite; pointer-events: none; }
  .top { position: relative; display: flex; align-items: center; gap: 12px; }
  .wide .top { gap: 16px; }
  .dn { position: relative; flex: none; width: 104px; height: 104px; }
  .wide .dn { width: 170px; height: 170px; }
  .gl { position: absolute; inset: 22%; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .22), rgba(244, 190, 90, 0) 70%); }
  svg { position: relative; width: 100%; height: 100%; }
  .arc { transition: stroke-dasharray .7s cubic-bezier(.2, .8, .2, 1), stroke-dashoffset .7s cubic-bezier(.2, .8, .2, 1); }
  .ct { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .ct b { font-size: 21px; font-weight: 700; letter-spacing: -.02em; line-height: 1.05; color: #F6E3A1; font-variant-numeric: tabular-nums; }
  .ct b.lg { font-size: 17px; }
  .wide .ct b { font-size: 30px; } .wide .ct b.lg { font-size: 26px; }
  .ct b small { font-size: .5em; color: #E8C277; } .ct b.warn { color: #F6C979; } .ct b.bad { color: #FF8A7E; }
  .ct span { white-space: nowrap; font-size: 10px; line-height: 1.25; color: #a99366; margin-top: 2px; }
  .kv { flex: 1; min-width: 0; }
  .cap { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #a99366; margin-bottom: 2px; }
  .dot { position: relative; width: 6px; height: 6px; border-radius: 50%; background: #E8C277; }
  .dot::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: #E8C277; animation: pl 2.2s ease-out infinite; }
  .row { display: flex; align-items: center; gap: 7px; padding: 6px 0; font-size: 12.5px; white-space: nowrap; }
  .wide .row { padding: 8px 0; font-size: 14px; }
  .row.ln { border-top: .5px solid rgba(232, 194, 119, .18); }
  .row i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .row span { flex: 1; min-width: 0; color: #cfc8b3; overflow: hidden; text-overflow: ellipsis; }
  .row .t { color: #F4EEDD; font-weight: 600; }
  .row b { font-weight: 700; font-variant-numeric: tabular-nums; }
  .row b.pos { color: #7ED08A; } .row b.neg { color: #FF8A7E; }
  .mt { position: relative; margin-top: 12px; }
  .ml { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 7px; font-size: 12px; color: #cfc8b3; white-space: nowrap; }
  .ml b { color: #F4EEDD; }
  .meter { position: relative; height: 9px; border-radius: 99px; background: rgba(232, 194, 119, .12); }
  .meter i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; transition: width .6s cubic-bezier(.2, .8, .2, 1), left .6s cubic-bezier(.2, .8, .2, 1); }
  .meter i.o { background: #E07A3C; border-radius: 0 99px 99px 0; }
  .meter u { position: absolute; top: -4px; bottom: -4px; width: 2px; border-radius: 2px; background: #F4EEDD; opacity: .55; }
  .vd { margin-top: 8px; font-size: 12px; line-height: 1.35; color: #cfc8b3; } .vd.warn { color: #F6C979; } .vd.bad { color: #FF8A7E; }
  @keyframes br { 50% { transform: scale(1.2); opacity: .6; } }
  @keyframes pl { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(3.4); opacity: 0; } }
  @keyframes rise { from { opacity: 0; transform: translateY(10px); } }
  @media (prefers-reduced-motion: reduce) { .au, .dot::after, .cd { animation: none; } }
</style>
