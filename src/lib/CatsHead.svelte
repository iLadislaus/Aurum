<script>
  import { _t } from './i18n.js';
  // Шапка «Категорий»: пончик «с конвертом / из Банка» прорисовывается при открытии, по орбите бегут огоньки.
  // Плитки — фильтр списка: нажатие показывает только эти категории, повторное — снова все
  let { nEnv = 0, nCash = 0, only = $bindable(''), wide = false, children } = $props();
  const tot = $derived(nEnv + nCash);
  const G = 2.5;
  const eL = $derived(tot ? Math.max(0.1, (nEnv / tot) * 100 - (nCash ? G : 0)) : 0);
  const cL = $derived(tot ? Math.max(0.1, (nCash / tot) * 100 - (nEnv ? G : 0)) : 0);
  const pick = (k) => (only = only === k ? '' : k);
</script>

<div class="cd" class:wide>
  <i class="au"></i>
  <div class="in">
    <div class="dn">
      <div class="gl"></div>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs><linearGradient id="cgE" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6D6" /><stop offset=".5" stop-color="#F6E3A1" /><stop offset="1" stop-color="#B8862C" /></linearGradient></defs>
        <circle cx="60" cy="60" r="58" fill="none" stroke="rgba(232,194,119,.22)" stroke-width=".6" stroke-dasharray="1 3" />
        <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(232,194,119,.1)" stroke-width="10" />
        <g transform="rotate(-90 60 60)">
          {#if nEnv}<circle class="sg" cx="60" cy="60" r="44" fill="none" pathLength="100" stroke-width="10" stroke-linecap="round" stroke="url(#cgE)" stroke-dasharray="{eL} 100" />{/if}
          {#if nCash}<circle class="sg c" cx="60" cy="60" r="44" fill="none" pathLength="100" stroke-width="10" stroke-linecap="round" stroke="#F4EEDD" stroke-opacity=".55" stroke-dasharray="{cL} 100" stroke-dashoffset={-((nEnv / tot) * 100)} />{/if}
        </g>
      </svg>
      <div class="orb"><i></i></div>
      <div class="orb b"><i></i></div>
      <div class="ct"><b>{tot}</b><span>{_t('категорий')}<br />{_t('расходов')}</span></div>
    </div>
    <div class="tl">
      <button class="st" class:on={only === 'env'} onclick={() => pick('env')}><span class="ico e">✉</span><span class="t"><b>{_t('С конвертом')}</b><small>{_t('копят заранее')}</small></span><span class="n g">{nEnv}</span></button>
      <button class="st" class:on={only === 'cash'} onclick={() => pick('cash')}><span class="ico">₴</span><span class="t"><b>{_t('Из Банка')}</b><small>{_t('платятся сразу')}</small></span><span class="n">{nCash}</span></button>
    </div>
    {@render children?.()}
  </div>
</div>

<style>
  .cd { position: relative; border-radius: 24px; overflow: hidden; color: #F4EEDD; padding: 16px; margin-bottom: 8px;
    background: radial-gradient(120% 140% at 85% 0%, #2b2310, #101010 62%); box-shadow: 0 0 0 .5px rgba(232, 194, 119, .45), 0 12px 26px -16px rgba(232, 194, 119, .4), inset 0 1px 0 rgba(255, 232, 160, .35); }
  .cd.wide { padding: 20px; border-radius: 26px; margin: 0; }
  .au { position: absolute; right: -40px; top: -60px; width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .26), rgba(244, 190, 90, 0) 66%); animation: br 6s ease-in-out infinite; pointer-events: none; }
  .in { position: relative; display: flex; align-items: center; gap: 12px; }
  .wide .in { gap: 22px; flex-wrap: wrap; }
  .wide .tl { min-width: 240px; }
  .wide .ct b { font-size: 34px; } .wide .ct span { font-size: 11px; } .wide .st { gap: 10px; padding: 10px 12px; } .wide .ico { width: 34px; height: 34px; } .wide .n { font-size: 24px; }
  .dn { position: relative; flex: none; width: 106px; height: 106px; }
  .wide .dn { width: 160px; height: 160px; }
  .gl { position: absolute; inset: 18%; border-radius: 50%; background: radial-gradient(circle, rgba(244, 190, 90, .25), rgba(244, 190, 90, 0) 70%); }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .sg { animation: fill 1.3s cubic-bezier(.3, .8, .2, 1) .15s both; } .sg.c { animation-delay: .55s; }
  @keyframes fill { from { stroke-dasharray: 0 100; } }
  .orb { position: absolute; inset: 0; animation: spin 9s linear infinite; pointer-events: none; }
  .orb i { position: absolute; left: 50%; top: -1px; width: 7px; height: 7px; margin-left: -3.5px; border-radius: 50%; background: #FFF6D6; box-shadow: 0 0 10px 3px rgba(246, 227, 161, .8); }
  .orb.b { inset: 12%; animation-duration: 14s; animation-direction: reverse; }
  .orb.b i { width: 5px; height: 5px; margin-left: -2.5px; background: #E8C277; box-shadow: 0 0 8px 2px rgba(232, 194, 119, .7); }
  .ct { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .ct b { font-size: 24px; font-weight: 700; letter-spacing: -.02em; line-height: 1.05; background: linear-gradient(100deg, #B8892B, #F6E3A1 45%, #FFF6D6 60%, #E8C277); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .ct span { font-size: 9.5px; line-height: 1.2; color: #a99366; }
  .tl { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .st { display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 10px; border-radius: 16px; text-align: left; font: inherit; color: inherit; border: 0; cursor: pointer;
    background: rgba(255, 255, 255, .04); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .18); transition: background .25s, box-shadow .25s, transform .2s; animation: rise .5s cubic-bezier(.2, .8, .2, 1) both; }
  .st + .st { animation-delay: .08s; }
  .st:active { transform: scale(.98); }
  .st.on { background: rgba(232, 194, 119, .13); box-shadow: inset 0 0 0 .5px rgba(240, 200, 110, .7), 0 0 22px -6px rgba(235, 185, 85, .6); }
  .ico { width: 30px; height: 30px; border-radius: 12px; display: grid; place-items: center; flex: none; font-size: 15px; font-weight: 700; background: rgba(244, 238, 221, .1); color: #F4EEDD; }
  .ico.e { background: rgba(232, 194, 119, .18); color: #F0CB82; }
  .t { flex: 1; min-width: 0; } .t b { display: block; font-size: 13.5px; font-weight: 600; white-space: nowrap; }
  .t small { display: block; font-size: 11.5px; color: #9A917B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .n { flex: none; font-size: 22px; font-weight: 700; letter-spacing: -.02em; }
  .n.g { background: linear-gradient(100deg, #B8892B, #F6E3A1 45%, #FFF6D6 60%, #E8C277); -webkit-background-clip: text; background-clip: text; color: transparent; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes br { 50% { transform: scale(1.2); opacity: .6; } }
  @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
  @media (prefers-reduced-motion: reduce) { .sg, .orb, .au, .st { animation: none; } }
</style>
