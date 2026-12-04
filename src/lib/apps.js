// Подключённые приложения (Garage): код подключения, список связей, отключение
import { sb } from './supabase.js';

// без похожих символов (0/O, 1/I/L): код удобно переписать руками
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_MIN = 10;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(8));
  return [...r].map((b) => ABC[b % ABC.length]).join('');
}
export const showCode = (c) => c.slice(0, 4) + '-' + c.slice(4);

// активные связи и ещё не истёкшие коды
export async function loadLinks() {
  const r = await sb.from('app_links').select('id,app,status,category_id,code_expires,created_at,claimed_at,last_used_at,categories(name)')
    .neq('status', 'revoked').order('created_at', { ascending: false });
  if (r.error) throw r.error;
  const now = Date.now();
  return r.data
    .filter((l) => l.status === 'active' || new Date(l.code_expires) > now)
    .map((l) => ({ ...l, category: l.categories?.name?.trim() || '' }));
}

// новый код: прежние неиспользованные коды отменяются; в базе хранится только хэш
export async function createCode(categoryId) {
  const code = newCode();
  const del = await sb.from('app_links').delete().eq('status', 'pending');
  if (del.error) throw del.error;
  const expires = new Date(Date.now() + CODE_MIN * 60000).toISOString();
  const r = await sb.from('app_links').insert({ app: 'garage', category_id: categoryId, code_hash: await sha256(code), code_expires: expires }).select('id').single();
  if (r.error) throw r.error;
  return { id: r.data.id, code, expires };
}

export async function cancelCode(id) {
  const r = await sb.from('app_links').delete().eq('id', id).eq('status', 'pending');
  if (r.error) throw r.error;
}

export async function revokeLink(id) {
  const r = await sb.from('app_links').update({ status: 'revoked', revoked_at: new Date().toISOString() }).eq('id', id);
  if (r.error) throw r.error;
}
