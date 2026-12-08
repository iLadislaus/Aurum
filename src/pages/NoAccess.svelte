<script>
  // Вошли через Google под адресом, которого нет в семье: данных не видно, предлагаем выйти и войти другим адресом
  import { auth, signOut } from '../lib/auth.svelte.js';
  const email = $derived(auth.session?.user?.email || '');
</script>

<section>
  <img src="./icon-192.png" alt="" width="96" height="96" />
  <h1>Нет доступа</h1>
  <p>Адрес <b>{email}</b> не приглашён в Aurum. Попросите владельца добавить его в «Ещё» → «Семейный доступ» или войдите другим Gmail.</p>
  <button class="go" onclick={signOut}>Войти другим аккаунтом</button>
</section>

<style>
  section { min-height: 100lvh; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px; gap: 8px; }
  img { border-radius: 22px; box-shadow: 0 10px 30px -10px rgba(232,194,119,.5); }
  h1 { margin: 12px 0 0; font-size: 28px; font-weight: 700; }
  p { margin: 0 0 20px; color: var(--muted); font-size: 15px; line-height: 1.4; max-width: 320px; }
  p b { color: var(--text); font-weight: 600; word-break: break-all; }
  .go { min-height: 50px; padding: 0 28px; border-radius: 14px; font-size: 17px; font-weight: 600; color: #2A1D05; background: linear-gradient(160deg, #EBC77A, #B8862C); }
</style>
