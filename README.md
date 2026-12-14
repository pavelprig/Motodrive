# MotoDrive — магазин мототехники

Учебный проект по дисциплине «Введение в интернет-технологии».

- **Вариант:** № 12 — Магазин мототехники (группа А «Каталог и подбор»).
- **Особенность проекта:** разделение техники по категориям прав (M, A1, A) и объёму двигателя — фильтры в каталоге и пометка на каждой карточке.
- **Адрес:** http://pavelprig.temp.swtest.ru/


## Тестовая учётная запись

| Email | Пароль |
|---|---|
| `demo@motodrive.ru` | `Demo12345` |

Учётная запись создаётся автоматически при старте, если заданы переменные `DEMO_USER_EMAIL` и `DEMO_USER_PASSWORD`. Файл базы данных в репозиторий не входит.

## Что сделано

| Работа | Содержание |
|---|---|
| ПР 1 | 5+ связанных страниц на семантической разметке, адаптивный макет (Flexbox/Grid), общий `style.css` |
| ПР 2 | Фильтры и сортировка каталога, проверка форм с ошибками у полей, курс валют ЦБ РФ через `fetch` (индикатор загрузки, обработка ошибок сети) |
| ПР 3 | Сервер на FastAPI, база SQLite (8 таблиц), регистрация и вход, пароли в виде хеша Argon2, параметризованные SQL-запросы, заказы пользователя |
| ПР 4 | Переменные окружения, `Dockerfile`, `docker-compose.yml`, размещение на хостинге по HTTPS |

## Структура проекта

```
app/                 серверная часть
  main.py            обработчики (API) и раздача страниц
  models.py          проверка входных данных
  security.py        хеширование паролей, сессии
  db.py, schema.sql  подключение и структура базы
  seed.py            начальные данные (16 товаров)
  config.py          настройки из переменных окружения
static/              страницы сайта (HTML, CSS, JS, изображения)
Dockerfile, docker-compose.yml, requirements.txt, .env.example
```

## Запуск без Docker

Нужен Python 3.12 или новее.

```powershell
python -m venv .venv
.venv\Scripts\activate          # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Откройте http://127.0.0.1:8000. При первом запуске создаётся файл `data/motodrive.db` и заполняется товарами. Чтобы создать тестового пользователя, перед запуском задайте переменные (PowerShell):

```powershell
$env:DEMO_USER_EMAIL="demo@motodrive.ru"; $env:DEMO_USER_PASSWORD="Demo12345"
```

Интерактивная документация API: http://127.0.0.1:8000/docs

## Запуск в Docker

```bash
docker compose up --build
```

Откройте http://localhost:8000. Данные базы хранятся в томе `motodrive-data` и переживают перезапуск контейнера.

Без compose:

```bash
docker build -t motodrive .
docker run -p 8000:8000 -v motodrive-data:/data \
  -e APP_ENV=production -e SECRET_KEY=длинная-случайная-строка \
  -e DEMO_USER_EMAIL=demo@motodrive.ru -e DEMO_USER_PASSWORD=Demo12345 \
  motodrive
```

## Переменные окружения

| Переменная | Назначение | По умолчанию |
|---|---|---|
| `APP_ENV` | `development` или `production` | `development` |
| `SECRET_KEY` | секрет для сессионных токенов; в `production` обязателен | временный ключ (только для разработки) |
| `DATABASE_PATH` | путь к файлу SQLite | `data/motodrive.db` (в Docker `/data/motodrive.db`) |
| `COOKIE_SECURE` | `true` при работе по HTTPS | `false` |
| `SESSION_TTL_HOURS` | срок жизни входа, часы | `168` |
| `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD` | тестовый пользователь | не создаётся |
| `PORT` | порт сервера в контейнере | `8000` |

Пример значений — в `.env.example`.

## Структура базы данных

| Таблица | Поля | Назначение |
|---|---|---|
| `users` | `id`, `email` (уникальный), `name`, `password_hash`, `created_at` | пользователи; пароль хранится только как хеш Argon2 |
| `sessions` | `token_hash` (PK), `user_id` → users, `expires_at` | сессии входа; хранится HMAC токена, а не сам токен |
| `categories` | `id`, `slug`, `title` | категории товаров: мотоциклы, экипировка, запчасти |
| `products` | `id`, `category_id` → categories, `name`, `description`, `price`, `image`, `image_alt`, `license_category` (M/A1/A), `engine_cc`, `is_featured` | каталог |
| `product_specs` | `id`, `product_id` → products, `name`, `value`, `position` | характеристики товара |
| `orders` | `id`, `user_id` → users, `status`, `recipient_name`, `phone`, `address`, `total`, `created_at` | заказы |
| `order_items` | `id`, `order_id` → orders, `product_id` → products, `quantity`, `price` | состав заказа; цена фиксируется на момент покупки |
| `feedback` | `id`, `name`, `email`, `message`, `created_at` | сообщения из формы обратной связи |

Связи: `categories 1—N products`, `products 1—N product_specs`, `users 1—N orders`, `orders 1—N order_items N—1 products`, `users 1—N sessions`.

## API

| Метод и путь | Доступ | Описание |
|---|---|---|
| `GET /api/products` | все | список товаров |
| `GET /api/products/{id}` | все | товар с характеристиками; `404`, если нет |
| `POST /api/auth/register` | все | регистрация и вход; `409`, если email занят; `422` при неверных данных |
| `POST /api/auth/login` | все | вход; `401` при неверной паре email/пароль |
| `POST /api/auth/logout` | все | выход |
| `GET /api/auth/me` | все | текущий пользователь или `null` |
| `POST /api/orders` | только вошедшие | создать заказ; цены берутся из базы |
| `GET /api/orders` | только вошедшие | заказы текущего пользователя |
| `POST /api/feedback` | все | сообщение из формы контактов |


