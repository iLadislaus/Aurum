<script>
  import { _t } from './i18n.js';
  // Боковое меню десктопа: то же золотое стекло, что у нижнего меню телефона
  import { nav } from './nav.svelte.js';
  import { go } from './hotkeys.js';
  import { inst, install, safariMac } from './install.svelte.js';
  import Icon from './Icon.svelte';
  import { openRules } from './rules.svelte.js';
  import { openLogos } from './logoswin.svelte.js';
  import { openNotify } from './notifywin.svelte.js';
  import { openMono } from './monowin.svelte.js';
  import { openApps } from './appswin.svelte.js';
  import { peek, refresh } from './cache.svelte.js';
  import { loadRules } from './data.js';
  import { openLang } from './langwin.svelte.js';
  import { LANGS, lang } from './i18n.js';

  const items = [
    { id: 'home', label: _t('Главная') },
    { id: 'ops', label: _t('Операции') },
    { id: 'accounts', label: _t('Счета') },
    { id: 'budget', label: _t('Бюджет') },
    { id: 'analytics', label: _t('Аналитика') }
  ];
  // бывшая страница «Ещё»: на компьютере эти окна открываются прямо из меню
  const tools = [
    { id: 'rules', label: _t('Правила'), icon: 'sliders', open: openRules },
    { id: 'logos', label: _t('Логотипы'), icon: 'tag', open: openLogos },
    { id: 'notify', label: _t('Уведомления'), icon: 'bell', open: openNotify },
    { id: 'mono', label: 'Monobank', icon: 'bank', open: openMono },
    { id: 'apps', label: _t('Приложения'), icon: 'car', open: openApps },
    { id: 'lang', label: _t('Язык'), icon: 'globe', open: openLang }
  ];
  $effect(() => { refresh('rules', loadRules).catch(() => {}); });
  const ruleCount = $derived(peek('rules')?.list.length ?? null);

  const isOn = (id) => nav.tab === id;
  const pick = go;
</script>

<!-- Золотой градиент для активных иконок (нижнее меню на десктопе не показывается) -->
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6E2A0" /><stop offset=".55" stop-color="#D9A542" /><stop offset="1" stop-color="#A9792A" /></linearGradient>
    <linearGradient id="ggd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9A542" /><stop offset=".55" stop-color="#B07C22" /><stop offset="1" stop-color="#7A540F" /></linearGradient>
  </defs>
</svg>

<nav class="sb" aria-label={_t('Основное меню')}>
  <div class="logo">Aurum</div>
  {#each items as it, i (it.id)}
    <button class="it" class:on={isOn(it.id)} onclick={() => pick(it.id)} aria-current={isOn(it.id) ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {#if it.id === 'home'}<path class="f" d="M12 3.4 3.6 10.6a.8.8 0 0 0-.3.6V19a1.5 1.5 0 0 0 1.5 1.5h4.2v-5.8h5.6v5.8h4.2A1.5 1.5 0 0 0 20.2 19v-7.8a.8.8 0 0 0-.3-.6z" />
        {:else if it.id === 'ops'}<path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" />
        {:else if it.id === 'accounts'}<path class="f" d="M4.5 6.5h13A2.5 2.5 0 0 1 20 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3 18.5V8a1.5 1.5 0 0 1 1.5-1.5z" /><path d="M6 6.5l9-2.8a1.4 1.4 0 0 1 1.8 1.3v1.5" />
        {:else if it.id === 'budget'}<path class="f" d="M11 3.6A8.6 8.6 0 1 0 20.4 13H11z" /><path class="f" d="M13.6 3.2a8.6 8.6 0 0 1 7.2 7.2h-7.2z" />
        {:else if it.id === 'analytics'}<path d="M4 20V11M10 20V5M16 20v-7M21.5 20h-19" />
        {/if}
      </svg>
      <span>{it.label}</span><kbd>{i + 1}</kbd>
    </button>
  {/each}
  <div class="sep">{_t('Настройки')}</div>
  {#each tools as t (t.id)}
    <button class="it tl" onclick={t.open}>
      <Icon name={t.icon} size={18} /><span>{t.label}</span>
      {#if t.id === 'rules' && ruleCount}<i class="pill">{ruleCount}</i>{/if}{#if t.id === 'lang'}<i class="lv">{lang.toUpperCase()}</i>{/if}
    </button>
  {/each}
  {#if !inst.done && inst.prompt}
    <button class="inst" onclick={install}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg><span>{_t('Установить приложение')}</span></button>
  {:else if !inst.done && safariMac()}
    <div class="inst tip">{_t('Установить: в Safari меню «Файл» → «Добавить в Dock»')}</div>
  {/if}
  <div class="keys"><span><kbd>N</kbd> {_t('новая операция')}</span><span><kbd>/</kbd> {_t('поиск')}</span><span><kbd>Esc</kbd> {_t('закрыть окно')}</span></div>
  <!-- знак приложения внизу меню: столбики растут, по орбите бежит огонёк, по золоту проходит блик -->
  <div class="mark" aria-hidden="true">
    <svg viewBox="0 0 120 96">
      <defs>
        <linearGradient id="mkB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D6" /><stop offset=".45" stop-color="#E8C277" /><stop offset="1" stop-color="#8A6212" /></linearGradient>
        <linearGradient id="mkO" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8A6212" stop-opacity=".2" /><stop offset=".5" stop-color="#F6E3A1" /><stop offset="1" stop-color="#B8862C" stop-opacity=".5" /></linearGradient>
        <linearGradient id="mkS" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset=".5" stop-color="#fff" stop-opacity=".75" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
        <clipPath id="mkC"><rect x="34" y="50" width="14" height="30" rx="3" /><rect x="53" y="38" width="14" height="42" rx="3" /><rect x="72" y="24" width="14" height="56" rx="3" /></clipPath>
      </defs>
      <ellipse class="glow" cx="60" cy="62" rx="40" ry="20" />
      <g class="bars"><rect class="b1" x="34" y="50" width="14" height="30" rx="3" /><rect class="b2" x="53" y="38" width="14" height="42" rx="3" /><rect class="b3" x="72" y="24" width="14" height="56" rx="3" /></g>
      <g clip-path="url(#mkC)"><rect class="shine" x="-30" y="10" width="22" height="80" fill="url(#mkS)" transform="skewX(-18)" /></g>
      <path id="mkP" class="orb" d="M14 74 C 30 92, 92 86, 110 52 C 116 40, 100 40, 88 46" />
      <circle class="spark" r="2.6"><animateMotion dur="3.6s" repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="linear"><mpath href="#mkP" /></animateMotion></circle>
    </svg>
  </div>
</nav>

<style>
  .sb { position: absolute; z-index: 10; top: 14px; bottom: 14px; left: 14px; width: 232px; padding: 18px 10px; border-radius: 30px; display: flex; flex-direction: column; gap: 4px;
    /* без размытия фона: панель на весь рост с backdrop-filter мерцала в полноэкранном Chrome на Mac */
    background: linear-gradient(170deg, #17130C, #0C0C0B 55%, #080808); contain: layout paint;
    box-shadow: inset 0 0 0 .5px var(--rim), inset 0 1.5px 0 var(--hi), 0 10px 30px var(--glass-shadow); user-select: none; -webkit-user-select: none; }
  .logo { padding: 4px 14px 18px; font-size: 24px; font-weight: 800; letter-spacing: -.02em;
    background: linear-gradient(100deg, #B8892B, #F6E3A1 45%, #FFF6D6 60%, #E8C277); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .it { display: flex; align-items: center; gap: 12px; height: 46px; padding: 0 14px; border-radius: 23px; color: var(--tab-muted); font-size: 15px; font-weight: 500; text-align: left; transition: color .25s, background .25s, box-shadow .25s; }
  .it:hover { color: var(--text); }
  svg { width: 22px; height: 22px; flex: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; fill: none; }
  .d { fill: currentColor; stroke: none; }
  .f { fill: none; }
  .on { color: var(--gold); font-weight: 600; background: var(--glass-sel); box-shadow: inset 0 0 0 .5px var(--glass-ring), inset 0 1px 0 var(--hi), 0 0 18px var(--glow); }
  .on svg { stroke: url(#gg); filter: drop-shadow(0 0 5px var(--glow)); }
  .on .f, .on .d { fill: url(#gg); }
  .it span { flex: 1; white-space: nowrap; }
  .sep { margin: 14px 14px 4px; font-size: 11.5px; font-weight: 600; letter-spacing: .4px; text-transform: uppercase; color: var(--tab-muted); opacity: .8; }
  .tl { height: 38px; font-size: 14px; gap: 14px; padding: 0 16px; }
  .tl :global(svg) { width: 18px; height: 18px; }
  .lv { font-style: normal; font-size: 11.5px; font-weight: 600; color: var(--tab-muted); }
  .pill { font-style: normal; font-size: 11.5px; font-weight: 600; padding: 2px 8px; border-radius: 10px; background: var(--gold-soft); color: var(--gold); }
  kbd { font: 600 11px/1 inherit; font-family: inherit; color: var(--tab-muted); opacity: 0; padding: 4px 6px; border-radius: 6px; background: var(--fill); transition: opacity .2s; }
  .it:hover kbd { opacity: .8; }
  .inst { margin-top: auto; display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 14px; border-radius: 20px; font-size: 13.5px; font-weight: 600; color: var(--gold); background: var(--gold-soft); text-align: left; }
  .inst svg { width: 18px; height: 18px; }
  .inst.tip { height: auto; padding: 10px 14px; font-weight: 500; font-size: 12.5px; line-height: 1.35; }
  .inst + .keys { margin-top: 14px; }
  .keys { margin-top: auto; display: flex; flex-direction: column; gap: 7px; padding: 0 14px 14px; font-size: 12px; color: var(--tab-muted); }
  .keys kbd { opacity: .9; margin-right: 6px; }
  .mark { display: grid; place-items: center; padding: 4px 0 2px; contain: paint; transform: translateZ(0); }
  .mark svg { width: 132px; height: 106px; stroke: none; fill: none; overflow: visible; filter: drop-shadow(0 6px 18px rgba(232, 194, 119, .28)); }
  .mark .glow { fill: rgba(244, 190, 90, .12); animation: mkGlow 4s ease-in-out infinite; transform-origin: 60px 62px; }
  .mark .bars rect { fill: url(#mkB); transform-box: fill-box; transform-origin: bottom; animation: mkGrow 1s cubic-bezier(.2, .9, .3, 1.2) both; }
  .mark .b2 { animation-delay: .12s; } .mark .b3 { animation-delay: .24s; }
  .mark .shine { animation: mkShine 5s ease-in-out 1.2s infinite; }
  .mark .orb { stroke: url(#mkO); stroke-width: 3.4; stroke-linecap: round; stroke-dasharray: 200; animation: mkDraw 1.4s cubic-bezier(.3, .8, .2, 1) .3s both; }
  .mark .spark { fill: #FFF6D6; filter: drop-shadow(0 0 4px #F6E3A1) drop-shadow(0 0 8px rgba(246, 227, 161, .7)); }
  @keyframes mkGrow { from { transform: scaleY(0); } }
  @keyframes mkDraw { from { stroke-dashoffset: 200; } }
  @keyframes mkShine { 0% { transform: skewX(-18deg) translateX(0); } 40%, 100% { transform: skewX(-18deg) translateX(170px); } }
  @keyframes mkGlow { 50% { transform: scale(1.12); opacity: .6; } }
  @media (prefers-reduced-motion: reduce) { .mark * { animation: none !important; } .mark .spark { display: none; } }
  /* невысокое окно: подсказки по клавишам прячем, чтобы влезли все пункты */
  @media (max-height: 820px) { .keys { display: none; } .mark { margin-top: auto; } .inst ~ .mark { margin-top: 10px; } }
  @media (max-height: 700px) { .mark { display: none; } }
  @media (prefers-color-scheme: light) and (max-width: 1023px) {
    .on { color: #8A6414; }
    .on svg { stroke: url(#ggd); }
    .on .f, .on .d { fill: url(#ggd); }
  }
</style>
