// Окно «Что в каком конверте»: открывается кнопкой «i» в Счетах, живёт в корне приложения (как остальные окна)
export const ei = $state({ open: false, envs: [] });
export const openEnvInfo = (envs) => { ei.envs = envs; ei.open = true; };
export const closeEnvInfo = () => { ei.open = false; };
