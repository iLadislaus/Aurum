import { dropCache } from './cache.svelte.js';
import { clearOps } from './opsstore.js';
import { sb } from './supabase.js';
import { familyMe } from './family.js';

// role: кто вошёл — 'owner' (владелец), 'member' (семья), 'none' (чужой аккаунт: данных не увидит).
// Настоящий замок — правила базы; роль нужна, чтобы показать понятный экран и спрятать управление семьёй.
export const auth = $state({ ready: false, session: null, error: '', role: 'owner' });

const ROLE = 'aurum.role1';
let roleFor = null;
async function checkRole(s) {
  const uid = s?.user?.id ?? null;
  if (uid === roleFor) return;
  roleFor = uid;
  if (!uid) { auth.role = 'owner'; return; }
  try { const c = JSON.parse(localStorage.getItem(ROLE) || 'null'); if (c?.uid === uid) auth.role = c.role; } catch { /* нет сохранённой */ }
  try {
    const role = await familyMe();
    if (roleFor !== uid) return;
    auth.role = role;
    try { localStorage.setItem(ROLE, JSON.stringify({ uid, role })); } catch { /* ок */ }
  } catch { /* без сети остаётся сохранённая роль */ }
}

export function startAuth() {
  sb.auth.getSession().then(({ data }) => {
    auth.session = data.session;
    auth.ready = true;
    checkRole(data.session);
  });
  sb.auth.onAuthStateChange((_e, s) => {
    auth.session = s;
    auth.ready = true;
    checkRole(s);
  });
}

export async function signInGoogle() {
  auth.error = '';
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname }
  });
  if (error) auth.error = error.message;
}

export const signOut = async () => { dropCache(); try { localStorage.removeItem('aurum.refs1'); localStorage.removeItem('aurum.rep1'); localStorage.removeItem(ROLE); } catch { /* ок */ } await clearOps().catch(() => {}); await sb.auth.signOut(); };
