// Окно «Язык»: открыто ли оно
export const lw = $state({ open: false });
export const openLang = () => { lw.open = true; };
export const closeLang = () => { lw.open = false; };
