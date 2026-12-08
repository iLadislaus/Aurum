// Окно «Семейный доступ»: открыто ли оно
export const fw = $state({ open: false });
export const openFamily = () => { fw.open = true; };
export const closeFamily = () => { fw.open = false; };
