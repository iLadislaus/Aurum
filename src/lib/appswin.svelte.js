// Окно «Подключённые приложения»: открыто ли оно
export const aw = $state({ open: false });
export const openApps = () => { aw.open = true; };
export const closeApps = () => { aw.open = false; };
