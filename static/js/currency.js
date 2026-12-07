// Курс валют ЦБ РФ (главная страница): внешний API через fetch.
import { createElement, setStatus } from './ui.js';

const CBR_URL = 'https://www.cbr-xml-daily.ru/daily_json.js';
const REQUEST_TIMEOUT_MS = 8000;

export async function fetchCurrencyRates() {
    const box = document.getElementById('currency-box');
    if (!box) return;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(CBR_URL, { signal: controller.signal });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const data = await response.json();
        const usd = data.Valute.USD.Value.toFixed(2);
        const eur = data.Valute.EUR.Value.toFixed(2);

        box.replaceChildren(createElement('strong', { text: 'Курс ЦБ РФ:' }), ` 1 USD = ${usd} ₽ | 1 EUR = ${eur} ₽`);
        box.classList.remove('is-loading', 'is-error');
        box.setAttribute('aria-busy', 'false');
    } catch {
        setStatus(box, 'error', 'Не удалось загрузить курс валют. Проверьте подключение к интернету и обновите страницу.');
    } finally {
        clearTimeout(timeoutId);
    }
}
