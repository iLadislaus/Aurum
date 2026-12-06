// Окно импорта операций из файла
export const imp = $state({ open: false });
export const openImport = () => { imp.open = true; };
export const closeImport = () => { imp.open = false; };
