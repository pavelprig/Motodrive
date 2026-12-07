// Корзина хранится в браузере как { id товара: количество }. Цены всегда берутся с сервера.
import { api } from './api.js';
import { getCurrentUser } from './account.js';
import {
    clearErrorsOnInput, createElement, formatPrice, runWithPending,
    setStatus, showServerError, validateFields
} from './ui.js';

const CART_KEY = 'motodrive-cart-v2';

export function loadCart() {
    try {
        const parsed = JSON.parse(localStorage.getItem(CART_KEY));
        if (!parsed || typeof parsed !== 'object') return {};
        return Object.fromEntries(
            Object.entries(parsed).filter(([, quantity]) => Number.isInteger(quantity) && quantity > 0)
        );
    } catch {
        return {};
    }
}

function saveCart(cart) {
    try {
        localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
        // Хранилище недоступно (например, приватный режим): корзина просто не сохранится.
    }
}

function addToCart(id) {
    const cart = loadCart();
    cart[id] = Math.min((cart[id] ?? 0) + 1, 99);
    saveCart(cart);
    updateCartBadge();
}

function changeQuantity(id, delta) {
    const cart = loadCart();
    if (!cart[id]) return;
    cart[id] = Math.min(cart[id] + delta, 99);
    if (cart[id] <= 0) delete cart[id];
    saveCart(cart);
    updateCartBadge();
}

function clearCart() {
    saveCart({});
    updateCartBadge();
}

export function updateCartBadge() {
    const badge = document.getElementById('cart-count');
    if (!badge) return;
    const total = Object.values(loadCart()).reduce((sum, quantity) => sum + quantity, 0);
    badge.textContent = total;
    badge.hidden = total === 0;
}

// Кнопки «Купить» создаются динамически, поэтому слушаем клики на уровне документа.
export function initAddToCart() {
    const timers = new WeakMap();

    document.addEventListener('click', event => {
        const button = event.target.closest('.add-to-cart');
        if (!button) return;

        addToCart(button.dataset.id);
        button.dataset.label ??= button.textContent;
        button.textContent = 'Добавлено ✓';
        button.classList.add('added');
        clearTimeout(timers.get(button));
        timers.set(button, setTimeout(() => {
            button.textContent = button.dataset.label;
            button.classList.remove('added');
        }, 1500));
    });
}

/* Страница корзины и оформление заказа (action.html) */
const QUANTITY_ACTIONS = { increase: 1, decrease: -1, remove: -Infinity };

const ORDER_FIELDS = ['recipient_name', 'phone', 'address'];
const ORDER_RULES = [
    { id: 'recipient_name', isValid: value => value.length >= 2, message: 'Укажите имя получателя (не менее 2 символов)' },
    { id: 'phone', isValid: value => /^\+?[\d\s()-]+$/.test(value) && value.replace(/\D/g, '').length >= 10,
      message: 'Введите телефон, например +7 928 123-45-67' },
    { id: 'address', isValid: value => value.length >= 5, message: 'Укажите адрес доставки (не менее 5 символов)' }
];

function createButton(label, action, id, ariaLabel) {
    return createElement('button', {
        className: 'btn btn-small',
        text: label,
        attrs: { type: 'button', 'data-action': action, 'data-id': id, 'aria-label': ariaLabel }
    });
}

function createCartRow(id, product, quantity) {
    const quantityCell = createElement('td', {}, createElement('div', { className: 'qty' },
        createButton('−', 'decrease', id, `Уменьшить количество: ${product.name}`),
        createElement('span', { text: `${quantity} шт.` }),
        createButton('+', 'increase', id, `Увеличить количество: ${product.name}`)
    ));
    return createElement('tr', {},
        createElement('td', {}, createElement('a', { text: product.name, attrs: { href: `/item.html?id=${id}` } })),
        quantityCell,
        createElement('td', { text: formatPrice(product.price) }),
        createElement('td', { text: formatPrice(product.price * quantity) }),
        createElement('td', {}, createButton('✕', 'remove', id, `Удалить из корзины: ${product.name}`))
    );
}

export async function initCartPage() {
    const body = document.getElementById('cart-body');
    if (!body) return;

    const status = document.getElementById('cart-status');
    const wrap = document.getElementById('cart-wrap');
    const totalCell = document.getElementById('cart-total');
    const emptyMessage = document.getElementById('cart-empty');
    const checkout = document.getElementById('checkout');
    const orderForm = document.getElementById('order-form');
    const loginPrompt = document.getElementById('checkout-login');
    const formError = document.getElementById('form-error');
    const success = document.getElementById('order-success');
    let orderPlaced = false;

    setStatus(status, 'loading', 'Загрузка корзины…');
    let products;
    try {
        products = new Map((await api.products()).map(product => [String(product.id), product]));
    } catch (error) {
        setStatus(status, 'error', `Не удалось загрузить корзину. ${error.message}`);
        return;
    }
    setStatus(status, 'done');

    // Убираем из корзины товары, которых больше нет в каталоге.
    const cart = loadCart();
    for (const id of Object.keys(cart)) {
        if (!products.has(id)) delete cart[id];
    }
    saveCart(cart);
    updateCartBadge();

    function render() {
        const entries = Object.entries(loadCart());
        let total = 0;
        body.replaceChildren();
        for (const [id, quantity] of entries) {
            const product = products.get(id);
            total += product.price * quantity;
            body.append(createCartRow(id, product, quantity));
        }

        const isEmpty = entries.length === 0;
        totalCell.textContent = formatPrice(total);
        emptyMessage.hidden = !isEmpty || orderPlaced;
        wrap.hidden = isEmpty;
        checkout.hidden = isEmpty;
    }

    function showLoginPrompt() {
        loginPrompt.hidden = false;
        orderForm.hidden = true;
    }

    body.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        changeQuantity(button.dataset.id, QUANTITY_ACTIONS[button.dataset.action]);
        render();
    });

    // Форма оформления доступна только вошедшему пользователю. Это удобство интерфейса:
    // настоящую проверку прав выполняет сервер.
    const user = await getCurrentUser();
    if (user) {
        orderForm.hidden = false;
        document.getElementById('recipient_name').value = user.name;
    } else {
        showLoginPrompt();
    }

    clearErrorsOnInput(ORDER_RULES);
    orderForm.addEventListener('submit', async event => {
        event.preventDefault();
        formError.textContent = '';
        if (!validateFields(ORDER_RULES)) return;

        const items = Object.entries(loadCart()).map(([id, quantity]) => ({
            product_id: Number(id),
            quantity
        }));

        try {
            const order = await runWithPending(document.getElementById('order-button'), () => api.createOrder({
                items,
                recipient_name: document.getElementById('recipient_name').value.trim(),
                phone: document.getElementById('phone').value.trim(),
                address: document.getElementById('address').value.trim()
            }));
            clearCart();
            orderPlaced = true;
            render();
            success.replaceChildren(
                `Заказ №${order.id} оформлен на сумму ${formatPrice(order.total)}. `,
                createElement('a', { text: 'Перейти к моим заказам', attrs: { href: '/profile.html' } })
            );
            success.hidden = false;
        } catch (error) {
            if (error.status === 401) {
                showLoginPrompt();
                return;
            }
            showServerError(error, ORDER_FIELDS);
        }
    });

    render();
}
