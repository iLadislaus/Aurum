<script>
  // Название на трёх языках. Первым идёт язык приложения; что вы пишете, переводится в пустые поля и в поля,
  // заполненные переводом (метка «перевод»). Поле, исправленное вами, больше не перезаписывается.
  import { LANGS, lang, _t } from './i18n.js';
  import { translate } from './translate.js';

  let { names = $bindable({ ru: '', uk: '', en: '' }), placeholder = '', max = 40, oninput } = $props();
  const order = [lang, ...LANGS.map((l) => l.id).filter((x) => x !== lang)];
  let auto = $state({}), busy = $state({});
  let timer, seq = 0;

  function typed(k, v) {
    names = { ...names, [k]: v };
    auto = { ...auto, [k]: false };
    oninput?.();
    clearTimeout(timer);
    if (!v.trim()) return;
    const n = ++seq;
    timer = setTimeout(async () => {
      const targets = order.filter((x) => x !== k && (!names[x]?.trim() || auto[x]));
      if (!targets.length) return;
      busy = Object.fromEntries(targets.map((x) => [x, true]));
      const res = await Promise.all(targets.map((x) => translate(v, k, x)));
      busy = {};
      if (n !== seq) return; // пока переводили, вы продолжили печатать
      const next = { ...names }, a = { ...auto };
      targets.forEach((x, i) => { if (res[i] && (!names[x]?.trim() || auto[x])) { next[x] = res[i]; a[x] = true; } });
      names = next; auto = a;
    }, 600);
  }
</script>

<div class="nf">
  {#each order as k (k)}
    <label class="f" class:miss={!names[k]?.trim()}>
      <b>{k.toUpperCase()}</b>
      <input value={names[k] ?? ''} maxlength={max} placeholder={k === lang ? placeholder : busy[k] ? _t('перевожу…') : ''} oninput={(e) => typed(k, e.currentTarget.value)} />
      {#if auto[k] && names[k]?.trim()}<i>{_t('перевод')}</i>{/if}
    </label>
  {/each}
</div>

<style>
  .nf { display: flex; flex-direction: column; gap: 8px; }
  .f { display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 8px 0 12px; border-radius: 13px; background: var(--fill); }
  .f b { width: 24px; flex: none; font-size: 12px; font-weight: 700; color: var(--gold); }
  .f input { flex: 1; min-width: 0; height: 100%; border: 0; outline: none; background: none; color: inherit; font: inherit; font-size: 16px; }
  .f i { font-style: normal; font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 99px; background: var(--gold-soft); color: var(--gold); white-space: nowrap; }
  .f:focus-within { box-shadow: 0 0 0 1.5px var(--gold); }
</style>
