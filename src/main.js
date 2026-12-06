import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app') });

// долгое нажатие ничего не выделяет и не открывает системное меню
document.addEventListener('contextmenu', (e) => e.preventDefault());

// работа без интернета: сохранённая копия приложения открывается и без сети (только в собранной версии)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
