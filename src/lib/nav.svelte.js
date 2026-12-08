// Вкладки нижнего меню и текущее состояние навигации
import { _t } from './i18n.js';
export const tabs = [
  { id: 'home', label: _t('Главная') },
  { id: 'accounts', label: _t('Счета') },
  { id: 'ops', label: _t('Операции') },
  { id: 'budget', label: _t('Бюджет') },
  { id: 'more', label: _t('Ещё') }
];

export const nav = $state({ tab: 'home' });
