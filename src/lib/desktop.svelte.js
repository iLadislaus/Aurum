// Десктопный вид включается сам, когда окно шире 1024 px: боковое меню, экраны на всю ширину, окна по центру.
// На телефоне и в узком окне всё остаётся как было.
export const DESKTOP_QUERY = '(min-width: 1024px)';

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DESKTOP_QUERY) : null;

export const view = $state({ desktop: mq ? mq.matches : false });

mq?.addEventListener?.('change', (e) => { view.desktop = e.matches; });
