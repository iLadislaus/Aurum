<script>
  // Боковое меню десктопа: то же золотое стекло, что у нижнего меню телефона
  import { nav } from './nav.svelte.js';
  import { go } from './hotkeys.js';
  import { inst, install, safariMac } from './install.svelte.js';
  import { openNewOp } from './newop.svelte.js';

  const items = [
    { id: 'home', label: 'Главная' },
    { id: 'ops', label: 'Операции' },
    { id: 'accounts', label: 'Счета' },
    { id: 'budget', label: 'Бюджет' },
    { id: 'analytics', label: 'Аналитика' },
    { id: 'more', label: 'Ещё' }
  ];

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

<nav class="sb" aria-label="Основное меню">
  <div class="logo">Aurum</div>
  {#each items as it, i (it.id)}
    <button class="it" class:on={isOn(it.id)} onclick={() => pick(it.id)} aria-current={isOn(it.id) ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {#if it.id === 'home'}<path class="f" d="M12 3.4 3.6 10.6a.8.8 0 0 0-.3.6V19a1.5 1.5 0 0 0 1.5 1.5h4.2v-5.8h5.6v5.8h4.2A1.5 1.5 0 0 0 20.2 19v-7.8a.8.8 0 0 0-.3-.6z" />
        {:else if it.id === 'ops'}<path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" />
        {:else if it.id === 'accounts'}<path class="f" d="M4.5 6.5h13A2.5 2.5 0 0 1 20 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3 18.5V8a1.5 1.5 0 0 1 1.5-1.5z" /><path d="M6 6.5l9-2.8a1.4 1.4 0 0 1 1.8 1.3v1.5" />
        {:else if it.id === 'budget'}<path class="f" d="M11 3.6A8.6 8.6 0 1 0 20.4 13H11z" /><path class="f" d="M13.6 3.2a8.6 8.6 0 0 1 7.2 7.2h-7.2z" />
        {:else if it.id === 'analytics'}<path d="M4 20V11M10 20V5M16 20v-7M21.5 20h-19" />
        {:else}<g class="d"><circle cx="5.5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="18.5" cy="12" r="1.7" /></g>{/if}
      </svg>
      <span>{it.label}</span><kbd>{i + 1}</kbd>
    </button>
  {/each}
  {#if !inst.done && inst.prompt}
    <button class="inst" onclick={install}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg><span>Установить приложение</span></button>
  {:else if !inst.done && safariMac()}
    <div class="inst tip">Установить: в Safari меню «Файл» → «Добавить в Dock»</div>
  {/if}
  <div class="keys"><span><kbd>N</kbd> новая операция</span><span><kbd>/</kbd> поиск</span><span><kbd>Esc</kbd> закрыть окно</span></div>
  <button class="add" onclick={() => openNewOp()} title="N">+ Операция</button>
</nav>

<style>
  .sb { position: absolute; z-index: 10; top: 14px; bottom: 14px; left: 14px; width: 232px; padding: 18px 10px; border-radius: 30px; display: flex; flex-direction: column; gap: 4px;
    background: var(--glass); -webkit-backdrop-filter: blur(22px) saturate(1.9); backdrop-filter: blur(22px) saturate(1.9);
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
  .it span { flex: 1; }
  kbd { font: 600 11px/1 inherit; font-family: inherit; color: var(--tab-muted); opacity: 0; padding: 4px 6px; border-radius: 6px; background: var(--fill); transition: opacity .2s; }
  .it:hover kbd { opacity: .8; }
  .inst { margin-top: auto; display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 14px; border-radius: 20px; font-size: 13.5px; font-weight: 600; color: var(--gold); background: var(--gold-soft); text-align: left; }
  .inst svg { width: 18px; height: 18px; }
  .inst.tip { height: auto; padding: 10px 14px; font-weight: 500; font-size: 12.5px; line-height: 1.35; }
  .inst + .keys { margin-top: 14px; }
  .keys { margin-top: auto; display: flex; flex-direction: column; gap: 7px; padding: 0 14px 14px; font-size: 12px; color: var(--tab-muted); }
  .keys kbd { opacity: .9; margin-right: 6px; }
  .add { height: 46px; border-radius: 23px; font-size: 15px; font-weight: 700; color: #1a150d;
    background: linear-gradient(180deg, #F6E3A1, #D9B24C); box-shadow: 0 6px 20px -6px rgba(232, 194, 119, .6), inset 0 1px 0 rgba(255, 255, 255, .6); }
  @media (prefers-color-scheme: light) and (max-width: 1023px) {
    .on { color: #8A6414; }
    .on svg { stroke: url(#ggd); }
    .on .f, .on .d { fill: url(#ggd); }
  }
</style>
