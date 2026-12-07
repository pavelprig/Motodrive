// Мелкие общие помощники: форматирование, создание элементов, статусы, проверка форм.

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function formatPrice(value) {
    return value.toLocaleString('ru-RU') + '\u00a0₽';
}

export function createElement(tag, { className, text, attrs } = {}, ...children) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    for (const [name, value] of Object.entries(attrs ?? {})) {
        element.setAttribute(name, value);
    }
    element.append(...children);
    return element;
}

// Строка статуса: 'loading' — крутилка, 'error' — сообщение об ошибке, 'done' — скрыть.
export function setStatus(element, state, message = '') {
    element.hidden = state === 'done';
    element.textContent = message;
    element.classList.toggle('is-loading', state === 'loading');
    element.classList.toggle('is-error', state === 'error');
    element.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
}

export function setFieldError(fieldId, message) {
    const errorElement = document.getElementById(`${fieldId}-error`);
    if (errorElement) errorElement.textContent = message;
    document.getElementById(fieldId)?.setAttribute('aria-invalid', message ? 'true' : 'false');
}

// rules: [{ id, isValid(value), message }]. Возвращает true, если все поля верны.
export function validateFields(rules) {
    let firstInvalid = null;
    for (const rule of rules) {
        const field = document.getElementById(rule.id);
        const valid = rule.isValid(field.value.trim());
        setFieldError(rule.id, valid ? '' : rule.message);
        if (!valid && !firstInvalid) firstInvalid = field;
    }
    firstInvalid?.focus();
    return firstInvalid === null;
}

export function clearErrorsOnInput(rules) {
    for (const rule of rules) {
        document.getElementById(rule.id).addEventListener('input', () => setFieldError(rule.id, ''));
    }
}

// Показывает ошибку сервера: у поля, если сервер указал поле, иначе общим сообщением под формой.
export function showServerError(error, fieldIds) {
    const fieldErrors = Object.entries(error.fieldErrors ?? {}).filter(([field]) => fieldIds.includes(field));
    fieldErrors.forEach(([field, message]) => setFieldError(field, message));
    document.getElementById('form-error').textContent = fieldErrors.length > 0 ? '' : error.message;
    if (fieldErrors.length > 0) document.getElementById(fieldErrors[0][0]).focus();
}

// Блокирует кнопку на время запроса, чтобы форму нельзя было отправить дважды.
export async function runWithPending(button, action) {
    button.disabled = true;
    try {
        return await action();
    } finally {
        button.disabled = false;
    }
}
