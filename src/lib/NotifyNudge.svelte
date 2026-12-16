<script>
  // Компьютер: если на этом устройстве уведомления выключены, предлагаем включить
  import { _t } from './i18n.js';
  import { nw, openNotify } from './notifywin.svelte.js';
  import { supported } from './push.js';

  const KEY = 'aurum.notifynudge';
  let show = $state(false), hidden = $state(read());
  function read() { try { return !!localStorage.getItem(KEY); } catch { return false; } }

  async function check() {
    if (!supported()) return false;
    if (Notification.permission !== 'granted') return true;
    const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
    return !(await reg?.pushManager.getSubscription());
  }
  // перепроверяем после закрытия окна «Уведомления»
  $effect(() => { if (!nw.open) check().then((v) => (show = v)).catch(() => {}); });
  function close() { hidden = true; try { localStorage.setItem(KEY, '1'); } catch { /* хранилище недоступно */ } }
</script>

{#if show && !hidden && !nw.open}
  <div class="nn" role="status">
    <span>{_t('Уведомления на этом устройстве выключены')}</span>
    <button class="go" onclick={openNotify}>{_t('Включить')}</button>
    <button class="x" aria-label={_t('Закрыть')} onclick={close}>✕</button>
  </div>
{/if}

<style>
  .nn { position: fixed; z-index: 20; right: 20px; bottom: 20px; display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 18px; border-radius: 99px; background: var(--card); border: 1px solid rgba(217, 180, 91, .6); box-shadow: 0 10px 30px rgba(0, 0, 0, .35); font-size: 14px; }
  .go { padding: 8px 16px; border-radius: 99px; background: linear-gradient(180deg, #F2D58F, #CD9A3A); color: #1a1206; font-weight: 600; }
  .x { width: 30px; height: 30px; border-radius: 50%; color: var(--muted); }
</style>
