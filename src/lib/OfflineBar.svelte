<script>
  import { _t } from './i18n.js';
  // Плашка «нет интернета»: экраны показывают последние сохранённые данные, записывать пока нельзя
  import { onMount } from 'svelte';
  import { prefetchAll } from './prefetch.js';
  import { net, netDown, netUp } from './net.svelte.js';
  // браузер сообщает только об отключённом Wi‑Fi; «Wi‑Fi есть, интернета нет» замечают сами запросы к базе (net.down)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) netDown();
  onMount(() => {
    const up = () => { netUp(); prefetchAll(true); };
    addEventListener('offline', netDown); addEventListener('online', up);
    return () => { removeEventListener('offline', netDown); removeEventListener('online', up); };
  });
  // пока связи нет, раз в 20 секунд пробуем снова: удачная сверка уберёт плашку
  $effect(() => {
    if (!net.down) return;
    const t = setInterval(() => prefetchAll(true), 20000);
    return () => clearInterval(t);
  });
</script>

{#if net.down}
  <div class="ob" role="status"><i></i><span><b>{_t('Нет интернета.')}</b> {_t('Показаны сохранённые данные, изменения пока не сохраняются')}</span></div>
{/if}

<style>
  .ob { position: fixed; z-index: 80; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 10px); transform: translateX(-50%); display: flex; align-items: center; gap: 9px; max-width: calc(100% - 32px); padding: 9px 16px; border-radius: 99px; font-size: 13px; color: #F4EEDD;
    background: rgba(30, 26, 18, .9); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: inset 0 0 0 .5px rgba(232, 194, 119, .45), 0 10px 28px rgba(0, 0, 0, .35); animation: in .35s cubic-bezier(.2, .9, .3, 1.2) both; }
  .ob i { width: 8px; height: 8px; flex: none; border-radius: 50%; background: #FF9F0A; box-shadow: 0 0 8px #FF9F0A; }
  .ob b { color: #F0CB82; }
  /* на компьютере — внизу по центру страницы, чтобы не закрывать заголовок */
  @media (min-width: 1024px) { .ob { top: auto; bottom: 22px; left: calc(50% + 130px); } }
  @keyframes in { from { opacity: 0; transform: translate(-50%, -10px); } }
</style>
