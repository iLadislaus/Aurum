<script>
  import { _t } from '../lib/i18n.js';
  import { cash } from '../lib/format.js';
  // «Вся наличка»: Cash, кошельки и конверты одной полосой
  let { box, wallets, envs, compact = false } = $props();
  const total = $derived(box + wallets + envs);
  const pc = (v) => (total > 0 ? Math.round((v / total) * 100) : 0);
  const parts = $derived([
    { n: 'Cash', v: box, c: '#E8C277', g: 'linear-gradient(90deg,#F6E3A1,#D9B24C)' },
    { n: _t('Кошельки'), v: wallets, c: '#E8A6A0', g: 'linear-gradient(90deg,#F0B3AA,#B06A66)' },
    { n: _t('Конверты'), v: envs, c: '#B8862C', g: 'linear-gradient(90deg,#B8862C,#5a4a2a)' }
  ].filter((p) => p.v > 0));
</script>

<div class="ca" class:compact>
  <div class="l"><small>{_t('Вся наличка')}</small><b>{cash(total, 0)}</b><small>{_t('Cash, кошельки и конверты')}</small></div>
  <div class="r">
    <div class="bar">{#each parts as p (p.n)}<i style:flex={p.v} style:background={p.g}></i>{/each}</div>
    <div class="lg">{#each parts as p (p.n)}<span><i style:background={p.c}></i>{p.n} <b>{cash(p.v, 0)}</b><em>{pc(p.v)}%</em></span>{/each}</div>
  </div>
</div>

<style>
  .ca { background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07); display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 26px; align-items: center; padding: 18px 22px; border-radius: 22px; color: #F4EEDD; }
  .ca.compact { grid-template-columns: 1fr; gap: 12px; padding: 16px; }
  .l b { display: block; font-size: 30px; font-weight: 700; letter-spacing: -.02em; margin: 2px 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .compact .l b { font-size: 26px; }
  .l small { display: block; font-size: 12.5px; color: #9A917B; }
  .bar { height: 12px; display: flex; gap: 3px; margin-bottom: 12px; }
  .bar i { border-radius: 99px; min-width: 6px; transform-origin: left; animation: gx 1s cubic-bezier(.2,.8,.2,1) .2s both; }
  @keyframes gx { from { transform: scaleX(0); } }
  .lg { display: flex; gap: 8px 22px; font-size: 13px; color: #cfc8b3; flex-wrap: wrap; }
  .lg span { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
  .lg i { width: 8px; height: 8px; border-radius: 50%; }
  .lg b { color: #F4EEDD; font-weight: 600; }
  .lg em { font-style: normal; color: #7D7560; }
</style>
