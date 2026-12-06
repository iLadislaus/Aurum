// Выбор категории для нескольких операций сразу
export const cp = $state({ open: false, type: 'EXPENSE', n: 0, pick: null });
export function openCatPick(type, n, pick) { Object.assign(cp, { type, n, pick, open: true }); }
export const closeCatPick = () => { cp.open = false; };
