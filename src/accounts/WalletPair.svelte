<script>
  import { _t } from '../lib/i18n.js';
  import { fmt } from '../lib/format.js';
  import { longpress } from '../lib/longpress.js';
  import { openAcct } from '../lib/acctsheet.svelte.js';
  import { openNewOp } from '../lib/newop.svelte.js';
  // Два кошелька одной парной карточкой: слева «Он» (золото), справа «Она» (розовое золото), ⇄ посередине — перевод между ними
  let { he, she, onmenu, compact = false } = $props();
  const open = (a) => openAcct({ id: a.id, name: a.name, kind: _t('Кошелёк'), balance: a.balance });
</script>

<div class="pair" class:compact>
  <button class="half he" onclick={() => open(he)} use:longpress={(el) => onmenu?.(el, he)}>
    <span class="who"><span class="av"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5z" fill="currentColor"/></svg></span>{_t('Он')}</span>
    <span><b class:neg={he.balance < 0}>{fmt(he.balance, 0)}<small>₴</small></b><span class="sub">{_t('кошелёк')}</span></span>
  </button>
  <button class="half she" onclick={() => open(she)} use:longpress={(el) => onmenu?.(el, she)}>
    <span class="who">{_t('Она')}<span class="av"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3.5c-3 0-5 2.3-5 5.3 0 2.4-.6 4-1.6 5.2 1.6.7 3.6.9 6.6.9s5-.2 6.6-.9c-1-1.2-1.6-2.8-1.6-5.2 0-3-2-5.3-5-5.3z" fill="currentColor" opacity=".55"/><circle cx="12" cy="8.6" r="3.6" fill="currentColor"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z" fill="currentColor"/></svg></span></span>
    <span><b class:neg={she.balance < 0}>{fmt(she.balance, 0)}<small>₴</small></b><span class="sub">{_t('кошелёк')}</span></span>
  </button>
  <button class="sw" aria-label={_t('Перевод между кошельками')} title={_t('Перевод между кошельками')} onclick={() => openNewOp(null, { acc: he.id, type: 'TRANSFER' })}>⇄</button>
</div>

<style>
  .pair { position: relative; height: 116px; border-radius: 20px; display: grid; grid-template-columns: 1fr 1fr; overflow: hidden; box-shadow: inset 0 0 0 .5px rgba(232,194,119,.35), 0 12px 26px -18px rgba(232,194,119,.5); }
  .pair.compact { height: 100px; border-radius: 18px; }
  .pair::before { content: ""; position: absolute; left: 50%; top: 14px; bottom: 14px; width: .5px; background: linear-gradient(180deg, transparent, rgba(232,194,119,.45), transparent); pointer-events: none; z-index: 1; }
  .half { padding: 14px 16px; display: flex; flex-direction: column; justify-content: space-between; text-align: left; color: #F4EEDD; min-width: 0; transition: filter .15s; }
  .half:hover { filter: brightness(1.12); }
  .he { background: linear-gradient(160deg, #2f2715, #12100a 80%); }
  .she { background: linear-gradient(200deg, #3a2224, #140c0d 80%); text-align: right; align-items: flex-end; }
  .who { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
  .he .who { color: #E8C277; } .she .who { color: #F0B3AA; }
  .av { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font-size: 13px; font-weight: 800; }
  .he .av { color: #1a150d; background: radial-gradient(circle at 35% 30%, #F6E3A1, #D9B24C 60%, #9C7420); }
  .she .av { color: #2a1214; background: radial-gradient(circle at 35% 30%, #FBDCD6, #E8A6A0 60%, #B06A66); }
  b { display: block; font-size: 26px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .compact b { font-size: 22px; }
  b small { font-size: .5em; margin-left: 2px; }
  .he b small { color: #E8C277; } .she b small { color: #F0B3AA; }
  b.neg { color: #FF8A7E; }
  .sub { display: block; font-size: 11.5px; color: #7D7560; }
  .sw { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 2; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: 13px; color: #E8C277; background: #0b0b0b; box-shadow: inset 0 0 0 .5px rgba(232,194,119,.5), 0 0 14px rgba(232,194,119,.25); transition: transform .15s; }
  .sw:hover { transform: translate(-50%, -50%) scale(1.1); }
</style>
