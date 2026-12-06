// Связь с базой: «нет» ставят места, которые перешли на сохранённую копию из-за сети.
// Нужна потому, что navigator.onLine часто врёт: Wi‑Fi подключён, а интернета нет.
export const net = $state({ down: false });
export const netDown = () => { net.down = true; };
export const netUp = () => { net.down = false; };
