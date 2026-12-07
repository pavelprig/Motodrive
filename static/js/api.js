// Единая точка общения с сервером: все запросы к /api проходят через request().

export class ApiError extends Error {
    constructor(status, message, fieldErrors = {}) {
        super(message);
        this.status = status;
        this.fieldErrors = fieldErrors;
    }
}

async function request(path, { method = 'GET', body } = {}) {
    const options = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(`/api${path}`, options);
    } catch {
        throw new ApiError(0, 'Нет связи с сервером. Проверьте подключение к интернету.');
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        const message = typeof payload?.detail === 'string' ? payload.detail : 'Не удалось выполнить запрос';
        throw new ApiError(response.status, message, payload?.errors ?? {});
    }
    return payload;
}

export const api = {
    products: () => request('/products'),
    product: id => request(`/products/${id}`),
    register: data => request('/auth/register', { method: 'POST', body: data }),
    login: data => request('/auth/login', { method: 'POST', body: data }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me: () => request('/auth/me'),
    createOrder: data => request('/orders', { method: 'POST', body: data }),
    myOrders: () => request('/orders'),
    sendFeedback: data => request('/feedback', { method: 'POST', body: data })
};
