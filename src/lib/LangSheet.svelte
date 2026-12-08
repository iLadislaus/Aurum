<script>
  // Окно «Язык»: русский, украинский, английский. Выбор сохраняется в аккаунте, приложение перезапускается
  import { lw, closeLang } from './langwin.svelte.js';
  import { LANGS, lang, setLang, t } from './i18n.js';
  import { sb } from './supabase.js';
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';

  let busy = $state('');
  async function pick(id) {
    if (id === lang || busy) return;
    busy = id;
    await setLang(id, sb);
  }
</script>

<Sheet open={lw.open} onclose={closeLang} fit title={t('Язык')} z={60}>
  <p class="sub">{t('Меню, кнопки, даты, а также названия категорий и счетов')}</p>
  <div class="grp">
    {#each LANGS as l (l.id)}
      <button class="it" class:on={l.id === lang} onclick={() => pick(l.id)} disabled={!!busy}>
        <span class="cd">{l.id.toUpperCase()}</span>
        <span class="m"><b>{l.name}</b><small>{busy === l.id ? '…' : l.ex}</small></span>
        {#if l.id === lang}<span class="ck"><Icon name="check" size={18} /></span>{/if}
      </button>
    {/each}
  </div>
  <p class="sub">{t('Выбор запоминается для вашего аккаунта и работает на телефоне и компьютере')}</p>
</Sheet>

<style>
  .sub { margin: 0 4px 12px; font-size: 13px; color: var(--muted); }
  .grp { background: var(--card); border-radius: 18px; overflow: hidden; margin-bottom: 12px; box-shadow: var(--shadow); }
  .it { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; text-align: left; position: relative; font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
  .it + .it::before { content: ""; position: absolute; top: 0; left: 66px; right: 0; height: .5px; background: var(--line); }
  .it.on { background: var(--gold-soft); }
  .cd { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--gold-soft); color: var(--gold); font-weight: 700; font-size: 13px; }
  .m { flex: 1; min-width: 0; }
  .m b { display: block; font-size: 16px; font-weight: 600; }
  .m small { display: block; font-size: 12.5px; color: var(--muted); }
  .ck { color: var(--gold); display: grid; }
</style>
