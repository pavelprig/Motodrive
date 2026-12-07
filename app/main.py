"""Сервер MotoDrive: API магазина мототехники и раздача статических страниц."""
import sqlite3
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import COOKIE_SECURE, SESSION_TTL_HOURS, STATIC_DIR
from .db import get_db, init_db
from .models import FeedbackIn, LoginIn, OrderIn, RegisterIn
from .security import create_session, hash_password, hash_token, now_string, verify_password

SESSION_COOKIE = "session"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="MotoDrive API", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    """Единый формат ошибки валидации: {"detail": "...", "errors": {"поле": "сообщение"}}."""
    errors = {}
    for error in exc.errors():
        field = str(error["loc"][-1])
        if error["type"] == "value_error":
            message = error["msg"].removeprefix("Value error, ")
        elif error["type"] == "missing":
            message = "Обязательное поле"
        else:
            message = "Некорректное значение"
        errors.setdefault(field, message)
    return JSONResponse(
        status_code=422,
        content={"detail": "Проверьте введённые данные", "errors": errors},
    )


# ---------- Текущий пользователь ----------

def get_optional_user(request: Request, db: sqlite3.Connection = Depends(get_db)):
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    row = db.execute(
        "SELECT users.id, users.name, users.email FROM sessions "
        "JOIN users ON users.id = sessions.user_id "
        "WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
        (hash_token(token), now_string()),
    ).fetchone()
    return dict(row) if row else None


def require_user(user=Depends(get_optional_user)):
    """Проверка прав на сервере: без входа обработчик недоступен, что бы ни показал браузер."""
    if user is None:
        raise HTTPException(status_code=401, detail="Требуется вход в аккаунт")
    return user


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_TTL_HOURS * 3600,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


# ---------- Каталог ----------

PRODUCT_COLUMNS = (
    "products.id, products.name, products.description, products.price, products.image, "
    "products.image_alt, products.license_category, products.engine_cc, products.is_featured, "
    "categories.slug AS category, categories.title AS category_title"
)


def product_to_dict(row: sqlite3.Row) -> dict:
    product = dict(row)
    product["is_featured"] = bool(product["is_featured"])
    return product


@app.get("/api/health", include_in_schema=False)
def health():
    return {"status": "ok"}


@app.get("/api/products")
def list_products(db: sqlite3.Connection = Depends(get_db)):
    rows = db.execute(
        "SELECT " + PRODUCT_COLUMNS + " FROM products "
        "JOIN categories ON categories.id = products.category_id ORDER BY products.id"
    ).fetchall()
    return [product_to_dict(row) for row in rows]


@app.get("/api/products/{product_id}")
def get_product(product_id: int, db: sqlite3.Connection = Depends(get_db)):
    row = db.execute(
        "SELECT " + PRODUCT_COLUMNS + " FROM products "
        "JOIN categories ON categories.id = products.category_id WHERE products.id = ?",
        (product_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Товар не найден")
    product = product_to_dict(row)
    specs = db.execute(
        "SELECT name, value FROM product_specs WHERE product_id = ? ORDER BY position",
        (product_id,),
    ).fetchall()
    product["specs"] = [dict(spec) for spec in specs]
    return product


# ---------- Регистрация и вход ----------

@app.post("/api/auth/register", status_code=201)
def register(data: RegisterIn, response: Response, db: sqlite3.Connection = Depends(get_db)):
    try:
        cursor = db.execute(
            "INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)",
            (data.email, data.name, hash_password(data.password)),
        )
        db.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Пользователь с таким email уже зарегистрирован")
    set_session_cookie(response, create_session(db, cursor.lastrowid))
    return {"id": cursor.lastrowid, "name": data.name, "email": data.email}


@app.post("/api/auth/login")
def login(data: LoginIn, response: Response, db: sqlite3.Connection = Depends(get_db)):
    row = db.execute(
        "SELECT id, name, email, password_hash FROM users WHERE email = ?",
        (data.email.strip().lower(),),
    ).fetchone()
    password_hash = row["password_hash"] if row else None
    if not verify_password(data.password, password_hash):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    set_session_cookie(response, create_session(db, row["id"]))
    return {"id": row["id"], "name": row["name"], "email": row["email"]}


@app.post("/api/auth/logout")
def logout(request: Request, response: Response, db: sqlite3.Connection = Depends(get_db)):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        db.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(token),))
        db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@app.get("/api/auth/me")
def me(user=Depends(get_optional_user)):
    """Всегда отвечает 200: {"user": null}, если вход не выполнен."""
    return {"user": user}


# ---------- Заказы (только для вошедших) ----------

@app.post("/api/orders", status_code=201)
def create_order(data: OrderIn, user=Depends(require_user), db: sqlite3.Connection = Depends(get_db)):
    # Одинаковые товары объединяем; цены берём из базы, а не от клиента.
    quantities: dict[int, int] = {}
    for item in data.items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity

    lines = []
    for product_id, quantity in quantities.items():
        product = db.execute(
            "SELECT id, name, price FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        if product is None:
            raise HTTPException(status_code=404, detail=f"Товар с номером {product_id} не найден")
        if quantity > 99:
            raise HTTPException(status_code=422, detail="Не более 99 штук одного товара")
        lines.append((product["id"], quantity, product["price"]))

    total = sum(quantity * price for _, quantity, price in lines)
    with db:
        cursor = db.execute(
            "INSERT INTO orders (user_id, recipient_name, phone, address, total) "
            "VALUES (?, ?, ?, ?, ?)",
            (user["id"], data.recipient_name, data.phone, data.address, total),
        )
        for product_id, quantity, price in lines:
            db.execute(
                "INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)",
                (cursor.lastrowid, product_id, quantity, price),
            )
    return {"id": cursor.lastrowid, "total": total, "status": "new"}


@app.get("/api/orders")
def list_orders(user=Depends(require_user), db: sqlite3.Connection = Depends(get_db)):
    orders = db.execute(
        "SELECT id, status, recipient_name, phone, address, total, created_at "
        "FROM orders WHERE user_id = ? ORDER BY id DESC",
        (user["id"],),
    ).fetchall()
    result = []
    for order in orders:
        items = db.execute(
            "SELECT products.id AS product_id, products.name, order_items.quantity, order_items.price "
            "FROM order_items JOIN products ON products.id = order_items.product_id "
            "WHERE order_items.order_id = ? ORDER BY order_items.id",
            (order["id"],),
        ).fetchall()
        result.append({**dict(order), "items": [dict(item) for item in items]})
    return result


# ---------- Обратная связь ----------

@app.post("/api/feedback", status_code=201)
def send_feedback(data: FeedbackIn, db: sqlite3.Connection = Depends(get_db)):
    db.execute(
        "INSERT INTO feedback (name, email, message) VALUES (?, ?, ?)",
        (data.name, data.email, data.message),
    )
    db.commit()
    return {"ok": True}


# ---------- Статические страницы (после API, чтобы не перехватывать /api/...) ----------

app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
