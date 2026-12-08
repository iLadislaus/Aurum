import { mount } from 'svelte';
import Quick from './Quick.svelte';

// Страница быстрой траты: без входа в аккаунт, по ключу из адреса (quick.html#k=…).
mount(Quick, { target: document.getElementById('app') });
document.addEventListener('contextmenu', (e) => e.preventDefault());
