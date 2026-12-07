"""Подключение к SQLite и подготовка базы."""
import os
import sqlite3
from pathlib import Path

from .config import DATABASE_PATH
from .seed import seed_database

SCHEMA_FILE = Path(__file__).with_name("schema.sql")


def connect() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DATABASE_PATH) or ".", exist_ok=True)
    # check_same_thread=False: FastAPI может выполнять зависимость и обработчик в разных потоках,
    # но одно соединение всегда принадлежит одному запросу и используется последовательно.
    conn = sqlite3.connect(DATABASE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_db():
    """Зависимость FastAPI: соединение на время одного запроса."""
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    conn = connect()
    try:
        conn.executescript(SCHEMA_FILE.read_text(encoding="utf-8"))
        seed_database(conn)
    finally:
        conn.close()
