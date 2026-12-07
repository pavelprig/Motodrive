// Форма обратной связи (contacts.html): проверка в браузере, затем отправка на сервер.
import { api } from './api.js';
import { EMAIL_PATTERN, clearErrorsOnInput, runWithPending, showServerError, validateFields } from './ui.js';

const CONTACT_FIELDS = ['name', 'email', 'message'];
const CONTACT_RULES = [
    { id: 'name', isValid: value => value.length >= 2, message: 'Имя должно быть не менее 2 символов' },
    { id: 'email', isValid: value => EMAIL_PATTERN.test(value), message: 'Введите корректный email, например ivan@mail.ru' },
    { id: 'message', isValid: value => value.length >= 5, message: 'Напишите сообщение (не менее 5 символов)' }
];

export function initContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const button = document.getElementById('contact-submit');
    const formError = document.getElementById('form-error');
    const successMessage = document.getElementById('form-success');
    clearErrorsOnInput(CONTACT_RULES);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        successMessage.hidden = true;
        formError.textContent = '';
        if (!validateFields(CONTACT_RULES)) return;

        try {
            await runWithPending(button, () => api.sendFeedback({
                name: document.getElementById('name').value.trim(),
                email: document.getElementById('email').value.trim(),
                message: document.getElementById('message').value.trim()
            }));
            successMessage.hidden = false;
            form.reset();
        } catch (error) {
            showServerError(error, CONTACT_FIELDS);
        }
    });
}
