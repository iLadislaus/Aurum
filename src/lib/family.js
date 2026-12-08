// Семейный доступ: владелец приглашает человека по Gmail, тот входит через Google и видит те же данные.
// Доступ к данным даёт база (функция is_family в правилах RLS), здесь только список и роль.
import { sb } from './supabase.js';

export const APP_URL = 'https://iladislaus.github.io/Aurum/';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// кто вошёл: 'owner' | 'member' | 'none'. Пока SQL семейного доступа не выполнен, функции нет — тогда всё как раньше.
export async function familyMe() {
  const r = await sb.rpc('family_me');
  if (r.error) {
    if (r.error.code === 'PGRST202' || /family_me/.test(r.error.message || '')) return 'owner';
    throw r.error;
  }
  return r.data || 'none';
}

export async function loadFamily() {
  const r = await sb.from('family_members').select('email,added_at,joined_at,last_seen_at').order('added_at');
  if (r.error) throw r.error;
  return r.data;
}

export async function addMember(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error('Введите адрес почты, например name@gmail.com');
  const r = await sb.from('family_members').insert({ email });
  if (r.error) throw new Error(r.error.code === '23505' ? 'Этот адрес уже в семье' : r.error.message);
  return email;
}

export async function removeMember(email) {
  const r = await sb.from('family_members').delete().eq('email', email);
  if (r.error) throw r.error;
}

export const inviteText = (email) =>
  `Приглашаю тебя в Aurum, наш общий учёт денег. Открой ${APP_URL} на телефоне и нажми «Войти через Google» под адресом ${email}. Потом «Поделиться» → «На экран „Домой“».`;
