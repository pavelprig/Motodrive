// Точка входа: каждая функция сама проверяет, есть ли на странице нужные ей элементы.
import { initAuthLink, initLoginPage, initProfilePage, initRegisterPage } from './account.js';
import { initAddToCart, initCartPage, updateCartBadge } from './cart.js';
import { initContactForm } from './contact.js';
import { fetchCurrencyRates } from './currency.js';
import { initCatalog, initHome, initItemPage } from './shop.js';

updateCartBadge();
initAddToCart();
initAuthLink();
initHome();
initCatalog();
initItemPage();
initCartPage();
initContactForm();
initLoginPage();
initRegisterPage();
initProfilePage();
fetchCurrencyRates();
