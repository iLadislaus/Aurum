<script>
  // Окно «Семейный доступ»: кто ещё видит Aurum, приглашение по Gmail, удаление из семьи
  import { untrack } from 'svelte';
  import { view } from './desktop.svelte.js';
  import { fw, closeFamily } from './familywin.svelte.js';
  import { auth } from './auth.svelte.js';
  import { loadFamily, addMember, removeMember, inviteText } from './family.js';
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';

  let list = $state(null), email = $state(''), busy = $state(false), msg = $state(''), bad = $state(false), ask = $state(null);
  const owner = $derived(auth.role === 'owner');
  const me = $derived((auth.session?.user?.email || '').toLowerCase());
  const say = (t, b = false) => { msg = t; bad = b; };

  async function load() {
    try { list = await loadFamily(); } catch (e) { list = []; say(/family_members/.test(e.message || '') ? 'Сначала выполните SQL семейного доступа в Supabase' : e.message || 'Нет связи', true); }
  }
  $effect(() => {
    if (!fw.open) return;
    untrack(() => { say(''); ask = null; email = ''; load(); });
  });

  async function run(job) {
    if (busy) return;
    busy = true; say('');
    try { await job(); } catch (e) { say(e.message || 'Не получилось, попробуйте ещё раз', true); }
    busy = false;
  }
  const add = () => run(async () => { const e = await addMember(email); email = ''; await load(); say(`${e} добавлен(а). Отправьте приглашение`); });
  const remove = (m) => run(async () => { await removeMember(m.email); ask = null; await load(); say(`${m.email} больше не видит Aurum`); });

  async function invite(m) {
    const text = inviteText(m.email);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); say('Текст приглашения скопирован');
    } catch { /* отменили отправку */ }
  }

  const day = (iso) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    return m < 2 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : day(iso);
  };
  const status = (m) => (m.joined_at ? `заходил(а) ${ago(m.last_seen_at || m.joined_at)}` : `приглашён(а) ${day(m.added_at)} · ещё не входил(а)`);
</script>

<Sheet open={fw.open} onclose={closeFamily} title="Семейный доступ" sub={list?.length ? `${list.length + 1} в семье` : ''} z={50} fit={view.desktop}>
  <div class="grp">
    <div class="it">
      <span class="ic"><Icon name="user" size={17} /></span>
      <span class="m"><b>{owner ? 'Вы' : 'Владелец'}</b><small>владелец Aurum{owner && me ? ' · ' + me : ''}</small></span>
    </div>
    {#each list || [] as m (m.email)}
      <div class="it">
        <span class="ic"><Icon name="family" size={17} /></span>
        <span class="m"><b>{m.email}{m.email === me ? ' (вы)' : ''}</b><small>{status(m)}</small></span>
      </div>
      {#if owner}
        <div class="acts">
          {#if !m.joined_at}<button class="sm" onclick={() => invite(m)}>Отправить приглашение</button>{/if}
          <button class="sm off" disabled={busy} onclick={() => (ask = m)} aria-label={`Убрать ${m.email}`}>Убрать</button>
        </div>
      {/if}
    {/each}
  </div>

  {#if ask}
    <div class="card warn" role="alertdialog" aria-label="Убрать из семьи">
      <p><b>{ask.email}</b> сразу перестанет видеть счета и операции. Операции, которые этот человек уже внёс, останутся.</p>
      <button class="rm" disabled={busy} onclick={() => remove(ask)}>Убрать из семьи</button>
      <button class="cancel" onclick={() => (ask = null)}>Отмена</button>
    </div>
  {:else if owner}
    <div class="card">
      <p class="lead">Человек из семьи входит через Google под своим Gmail и видит всё то же, что и вы: счета, операции, бюджет. Может добавлять и править операции.</p>
      <ul>
        <li><Icon name="check" size={13} />общие данные, без второго учёта с нуля</li>
        <li><Icon name="check" size={13} />убрать из семьи можно в любой момент</li>
        <li class="no"><Icon name="close" size={13} />приглашать и убирать других может только владелец</li>
      </ul>
      <label class="r"><span>Gmail</span>
        <input type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="name@gmail.com" bind:value={email}
          onkeydown={(e) => { if (e.key === 'Enter') add(); }} />
      </label>
      <button class="go" disabled={busy || !email.trim()} onclick={add}>{busy ? 'Добавляю…' : 'Добавить в семью'}</button>
      <p class="hint">Затем нажмите «Отправить приглашение», чтобы отправить ссылку и подсказку.</p>
    </div>
  {:else}
    <p class="hint">Вы в семье владельца: видите и ведёте общий учёт. Приглашать других может только владелец.</p>
  {/if}
  {#if msg}<p class="msg" class:bad role="status">{msg}</p>{/if}
</Sheet>

<style>
  .grp, .card { margin-bottom: 12px; border-radius: 18px; background: var(--card); box-shadow: var(--shadow); overflow: hidden; }
  .card { padding: 14px 16px; }
  .it { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 11px 14px; position: relative; }
  .acts { display: flex; gap: 8px; padding: 0 14px 12px 56px; margin-top: -4px; }
  .it + .it::before, .acts + .it::before { content: ""; position: absolute; top: 0; left: 58px; right: 0; height: .5px; background: var(--line); }
  .ic { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--gold-soft); color: var(--gold); flex: none; }
  .m { flex: 1; min-width: 0; }
  .m b { display: block; font-weight: 500; font-size: 15px; word-break: break-all; }
  .m small { display: block; color: var(--muted); font-size: 12px; }
  .sm { min-height: 34px; padding: 0 12px; border-radius: 17px; font-size: 13px; font-weight: 600; color: var(--gold); background: var(--gold-soft); flex: none; }
  .sm.off { color: var(--neg); background: var(--fill); }
  .lead { margin: 0 0 10px; font-size: 14px; line-height: 1.4; }
  ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; font-size: 13px; }
  li { display: flex; align-items: center; gap: 8px; color: var(--pos); }
  li.no { color: var(--muted); }
  .r { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: .5px solid var(--line); font-size: 15px; }
  .r span { color: var(--muted); flex: none; }
  input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: 16px; text-align: right; }
  input::placeholder { color: var(--ter); }
  .go, .rm, .cancel { display: block; width: 100%; min-height: 46px; border-radius: 23px; font-size: 16px; font-weight: 600; margin-top: 10px; }
  .go { color: #2A1D05; background: linear-gradient(#EBC77A, #C99A3C); }
  .rm { color: #fff; background: var(--neg); }
  .cancel { font-size: 15px; background: var(--fill); }
  .warn p { margin: 0; font-size: 14px; line-height: 1.4; }
  button:disabled { opacity: .5; }
  .hint { margin: 10px 4px 0; text-align: center; font-size: 12px; color: var(--muted); line-height: 1.4; }
  .msg { margin: 4px 4px 0; text-align: center; font-size: 13px; color: var(--pos); }
  .msg.bad { color: var(--neg); }
</style>
