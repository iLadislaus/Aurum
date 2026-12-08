// Автоперевод коротких названий (счёт, категория) через бесплатный сервис MyMemory, без ключа.
// Не получилось (нет сети, лимит) — возвращаем пустую строку, поле остаётся для ручного ввода.
const cache = new Map();
const up = (src, s) => (src && src[0] === src[0].toUpperCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export async function translate(text, from, to) {
  const q = text.trim();
  if (!q || from === to) return q;
  const key = `${from}|${to}|${q}`;
  if (cache.has(key)) return cache.get(key);
  try {
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${from}|${to}`);
    if (!r.ok) return '';
    const j = await r.json();
    const s = String(j?.responseData?.translatedText ?? '').trim();
    // сервис при ошибке пишет её текст вместо перевода
    if (!s || j?.responseStatus !== 200 || /MYMEMORY|QUERY LENGTH|INVALID/i.test(s)) return '';
    const out = up(q, s.replace(/[.!]$/, '').slice(0, 40));
    cache.set(key, out);
    return out;
  } catch { return ''; }
}
