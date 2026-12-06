// Десктопный вид включается сам, когда окно шире 1024 px: боковое меню, экраны на всю ширину, окна по центру.
// На телефоне и в узком окне всё остаётся как было.
export const DESKTOP_QUERY = '(min-width: 1024px)';

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DESKTOP_QUERY) : null;

export const view = $state({ desktop: mq ? mq.matches : false });

mq?.addEventListener?.('change', (e) => { view.desktop = e.matches; });

// Открытые окна: Esc закрывает верхнее (с самым большим z), как на Mac и Windows
const layers = new Set();
export function layer(z, close) {
  const l = { z, close, at: layers.size };
  layers.add(l);
  return () => layers.delete(l);
}
export const anyLayer = () => layers.size > 0;
export function closeTop() {
  let top = null;
  for (const l of layers) if (!top || l.z > top.z || (l.z === top.z && l.at >= top.at)) top = l;
  if (!top) return false;
  top.close();
  return true;
}

// сигналы экранам: find — открыть поиск в «Операциях», changed — операции изменились (импорт), список надо перечитать
export const keys = $state({ find: false, changed: 0 });
