// Обращение к функции quick: ключ берём из адреса (#k=…) и запоминаем, чтобы страница с экрана «Домой» открывалась и без него.
const URL = 'https://ozgorwowudjhyvdncilu.supabase.co/functions/v1/quick';
const STORE = 'aurum.quick.k';

export function quickKey() {
  const m = location.hash.match(/k=([0-9a-f]{32,64})/i);
  if (m) { try { localStorage.setItem(STORE, m[1]); } catch { /* приватный режим */ } return m[1]; }
  try { return localStorage.getItem(STORE) || ''; } catch { return ''; }
}

export async function call(body) {
  let r;
  try {
    r = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k: quickKey(), ...body }) });
  } catch {
    throw new Error('Нет интернета. Попробуйте ещё раз');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) throw new Error(data.message || 'Не получилось, попробуйте ещё раз');
  return data;
}
