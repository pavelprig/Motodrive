// Главная, каталог и страница товара: данные приходят с сервера (GET /api/products).
import { api } from './api.js';
import { createElement, formatPrice, setFieldError, setStatus } from './ui.js';

function describeVehicle(product) {
    if (!product.license_category) return null;
    return `Категория ${product.license_category} · ${product.engine_cc.toLocaleString('ru-RU')} см³`;
}

function createProductCard(product, headingTag, buttonKind) {
    const meta = describeVehicle(product);
    const action = buttonKind === 'details'
        ? createElement('a', { className: 'btn', text: 'Подробнее', attrs: { href: `/item.html?id=${product.id}` } })
        : createElement('button', {
            className: 'btn add-to-cart',
            text: 'Купить',
            attrs: { type: 'button', 'data-id': product.id }
        });

    return createElement('article', { className: 'card' },
        createElement('img', {
            attrs: { src: `/images/${product.image}`, alt: product.image_alt, loading: 'lazy' }
        }),
        createElement('div', { className: 'card-content' },
            createElement(headingTag, { className: 'card-title' },
                createElement('a', { text: product.name, attrs: { href: `/item.html?id=${product.id}` } })
            ),
            ...(meta ? [createElement('p', { className: 'card-meta', text: meta })] : []),
            createElement('p', { className: 'price', text: formatPrice(product.price) }),
            action
        )
    );
}

/* Главная */
export async function initHome() {
    const grid = document.getElementById('featured-grid');
    if (!grid) return;

    const status = document.getElementById('featured-status');
    try {
        const products = await api.products();
        grid.replaceChildren(
            ...products.filter(product => product.is_featured).map(product => createProductCard(product, 'h3', 'details'))
        );
        setStatus(status, 'done');
    } catch (error) {
        setStatus(status, 'error', `Не удалось загрузить товары. ${error.message}`);
    }
}

/* Каталог: фильтры и сортировка работают на странице без перезагрузки */
const SORTERS = {
    'default': (a, b) => a.index - b.index,
    'price-asc': (a, b) => a.product.price - b.product.price,
    'price-desc': (a, b) => b.product.price - a.product.price,
    'name': (a, b) => a.product.name.localeCompare(b.product.name, 'ru')
};

function parseLimit(rawValue, example) {
    const raw = rawValue.replace(/\s/g, '');
    if (raw === '') return { value: Infinity };
    if (!/^\d+$/.test(raw)) {
        return { error: `Введите целое число, например ${example}` };
    }
    return { value: Number(raw) };
}

export async function initCatalog() {
    const form = document.getElementById('filter-form');
    const grid = document.getElementById('catalog-grid');
    if (!form || !grid) return;

    const searchInput = document.getElementById('search-input');
    const categoryFilter = document.getElementById('category-filter');
    const licenseFilter = document.getElementById('license-filter');
    const engineInput = document.getElementById('engine-max');
    const priceInput = document.getElementById('price-max');
    const sortSelect = document.getElementById('sort-select');
    const status = document.getElementById('catalog-status');
    const emptyMessage = document.getElementById('empty-message');

    let items = [];

    function applyFilters() {
        if (items.length === 0) return;

        const maxPrice = parseLimit(priceInput.value, '20000');
        const maxEngine = parseLimit(engineInput.value, '250');
        setFieldError('price-max', maxPrice.error ?? '');
        setFieldError('engine-max', maxEngine.error ?? '');
        if (maxPrice.error || maxEngine.error) return;

        const searchText = searchInput.value.trim().toLowerCase();
        let visibleCount = 0;

        for (const item of items) {
            const { product } = item;
            const isVisible = product.name.toLowerCase().includes(searchText)
                && (categoryFilter.value === 'all' || product.category === categoryFilter.value)
                && (licenseFilter.value === 'all' || product.license_category === licenseFilter.value)
                && (maxEngine.value === Infinity || (product.engine_cc !== null && product.engine_cc <= maxEngine.value))
                && product.price <= maxPrice.value;
            item.element.hidden = !isVisible;
            if (isVisible) visibleCount++;
        }

        [...items].sort(SORTERS[sortSelect.value]).forEach(item => grid.append(item.element));
        emptyMessage.hidden = visibleCount > 0;
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        applyFilters();
    });
    form.addEventListener('input', applyFilters);
    form.addEventListener('change', applyFilters);

    try {
        const products = await api.products();
        items = products.map((product, index) => ({
            product,
            index,
            element: createProductCard(product, 'h2', 'buy')
        }));
        grid.replaceChildren(...items.map(item => item.element));
        setStatus(status, 'done');
        applyFilters();
    } catch (error) {
        setStatus(status, 'error', `Не удалось загрузить каталог. ${error.message}`);
    }
}

/* Страница товара: /item.html?id=3 */
export async function initItemPage() {
    const root = document.getElementById('item-root');
    if (!root) return;

    const title = document.getElementById('item-title');
    const status = document.getElementById('item-status');
    const id = new URLSearchParams(location.search).get('id');

    if (!/^\d+$/.test(id ?? '')) {
        setStatus(status, 'error', 'Товар не указан. Выберите его в каталоге.');
        return;
    }

    try {
        const product = await api.product(id);
        document.title = `MotoDrive — ${product.name}`;
        title.textContent = product.name;

        const meta = describeVehicle(product);
        root.replaceChildren(
            createElement('img', {
                className: 'item-image',
                attrs: { src: `/images/${product.image}`, alt: product.image_alt }
            }),
            createElement('div', { className: 'item-info' },
                createElement('p', { className: 'item-price', text: formatPrice(product.price) }),
                ...(meta ? [createElement('p', { className: 'badge', text: meta })] : []),
                createElement('h2', { className: 'item-subtitle', text: 'Характеристики' }),
                createElement('ul', {}, ...product.specs.map(spec =>
                    createElement('li', { text: `${spec.name}: ${spec.value}` })
                )),
                createElement('p', { className: 'item-description' },
                    createElement('strong', { text: 'Описание: ' }), product.description
                ),
                createElement('button', {
                    className: 'btn add-to-cart',
                    text: 'Добавить в корзину',
                    attrs: { type: 'button', 'data-id': product.id }
                })
            )
        );
        root.hidden = false;
        setStatus(status, 'done');
    } catch (error) {
        const message = error.status === 404
            ? 'Такого товара нет. Вернитесь в каталог и выберите другой.'
            : `Не удалось загрузить товар. ${error.message}`;
        setStatus(status, 'error', message);
    }
}
