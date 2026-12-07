// Учётная запись: состояние входа в шапке, страницы входа, регистрации и профиля.
import { api } from './api.js';
import {
    EMAIL_PATTERN, clearErrorsOnInput, createElement, formatPrice,
    runWithPending, setStatus, showServerError, validateFields
} from './ui.js';

const ALLOWED_NEXT_PAGES = ['action.html', 'profile.html'];
const ORDER_STATUS_LABELS = {
    new: 'Принят',
    processing: 'Собирается',
    shipped: 'Отправлен',
    done: 'Выполнен',
    cancelled: 'Отменён'
};

let userPromise = null;

// Текущий пользователь запрашивается один раз за загрузку страницы. null — вход не выполнен.
export function getCurrentUser() {
    userPromise ??= api.me().then(result => result.user).catch(() => null);
    return userPromise;
}

export async function initAuthLink() {
    const link = document.getElementById('auth-link');
    if (!link) return;
    if (await getCurrentUser()) {
        link.textContent = 'Профиль';
        link.href = '/profile.html';
    }
}

function redirectAfterAuth() {
    const next = new URLSearchParams(location.search).get('next');
    location.replace('/' + (ALLOWED_NEXT_PAGES.includes(next) ? next : 'profile.html'));
}

/* Вход */
const LOGIN_RULES = [
    { id: 'email', isValid: value => EMAIL_PATTERN.test(value), message: 'Введите корректный email, например ivan@mail.ru' },
    { id: 'password', isValid: value => value.length > 0, message: 'Введите пароль' }
];

export async function initLoginPage() {
    const form = document.getElementById('login-form');
    if (!form) return;
    if (await getCurrentUser()) return redirectAfterAuth();

    const button = document.getElementById('login-submit');
    const formError = document.getElementById('form-error');
    clearErrorsOnInput(LOGIN_RULES);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        formError.textContent = '';
        if (!validateFields(LOGIN_RULES)) return;

        try {
            await runWithPending(button, () => api.login({
                email: document.getElementById('email').value.trim(),
                password: document.getElementById('password').value
            }));
            redirectAfterAuth();
        } catch (error) {
            showServerError(error, []);
        }
    });
}

/* Регистрация */
const REGISTER_RULES = [
    { id: 'name', isValid: value => value.length >= 2, message: 'Имя должно быть не менее 2 символов' },
    { id: 'email', isValid: value => EMAIL_PATTERN.test(value), message: 'Введите корректный email, например ivan@mail.ru' },
    { id: 'password', isValid: value => value.length >= 8, message: 'Пароль должен быть не менее 8 символов' }
];

export async function initRegisterPage() {
    const form = document.getElementById('register-form');
    if (!form) return;
    if (await getCurrentUser()) return redirectAfterAuth();

    const button = document.getElementById('register-submit');
    const formError = document.getElementById('form-error');
    clearErrorsOnInput(REGISTER_RULES);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        formError.textContent = '';
        if (!validateFields(REGISTER_RULES)) return;

        try {
            await runWithPending(button, () => api.register({
                name: document.getElementById('name').value.trim(),
                email: document.getElementById('email').value.trim(),
                password: document.getElementById('password').value
            }));
            redirectAfterAuth();
        } catch (error) {
            showServerError(error, ['name', 'email', 'password']);
        }
    });
}

/* Профиль и заказы */
function formatDate(sqlTime) {
    return new Date(sqlTime.replace(' ', 'T') + 'Z').toLocaleString('ru-RU', {
        dateStyle: 'medium',
        timeStyle: 'short'
    });
}

function createOrderCard(order) {
    const items = order.items.map(item => createElement('li', {
        text: `${item.name} × ${item.quantity} — ${formatPrice(item.price * item.quantity)}`
    }));
    return createElement('article', { className: 'order-card' },
        createElement('h3', { text: `Заказ №${order.id} от ${formatDate(order.created_at)}` }),
        createElement('p', {}, 'Статус: ', createElement('span', {
            className: 'badge',
            text: ORDER_STATUS_LABELS[order.status] ?? order.status
        })),
        createElement('ul', {}, ...items),
        createElement('p', { text: `Доставка: ${order.address}, ${order.phone}` }),
        createElement('p', { className: 'total-price', text: `Итого: ${formatPrice(order.total)}` })
    );
}

export async function initProfilePage() {
    const profile = document.getElementById('profile');
    if (!profile) return;

    const profileStatus = document.getElementById('profile-status');
    const user = await getCurrentUser();
    if (!user) {
        location.replace('/login.html?next=profile.html');
        return;
    }

    document.getElementById('profile-name').textContent = user.name;
    document.getElementById('profile-email').textContent = user.email;
    setStatus(profileStatus, 'done');
    profile.hidden = false;

    document.getElementById('logout-button').addEventListener('click', async () => {
        try {
            await api.logout();
            location.replace('/index.html');
        } catch (error) {
            setStatus(profileStatus, 'error', error.message);
        }
    });

    const ordersStatus = document.getElementById('orders-status');
    const ordersList = document.getElementById('orders-list');
    try {
        const orders = await api.myOrders();
        setStatus(ordersStatus, 'done');
        document.getElementById('orders-empty').hidden = orders.length > 0;
        ordersList.replaceChildren(...orders.map(createOrderCard));
    } catch (error) {
        if (error.status === 401) {
            location.replace('/login.html?next=profile.html');
            return;
        }
        setStatus(ordersStatus, 'error', `Не удалось загрузить заказы. ${error.message}`);
    }
}
