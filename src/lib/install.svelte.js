// Установка как приложения на компьютер: Chrome и Edge дают своё окно установки, в Safari — «Файл → Добавить в Dock»
export const inst = $state({ prompt: null, done: false });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (typeof window !== 'undefined') {
  inst.done = standalone();
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); inst.prompt = e; });
  addEventListener('appinstalled', () => { inst.prompt = null; inst.done = true; });
}
export const safariMac = () => typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent) && /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent);
export async function install() {
  const p = inst.prompt;
  if (!p) return;
  p.prompt();
  const r = await p.userChoice.catch(() => null);
  if (r?.outcome === 'accepted') inst.done = true;
  inst.prompt = null;
}
