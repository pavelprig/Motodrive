"""Настройки приложения. Все значения берутся из переменных окружения."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

APP_ENV = os.getenv("APP_ENV", "development")
DATABASE_PATH = os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "motodrive.db"))
SESSION_TTL_HOURS = int(os.getenv("SESSION_TTL_HOURS", "168"))
# За HTTPS cookie должна быть помечена Secure; локально (http) этот флаг выключен.
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

# Необязательная тестовая учётная запись для проверки работы (создаётся при старте).
DEMO_USER_EMAIL = os.getenv("DEMO_USER_EMAIL")
DEMO_USER_PASSWORD = os.getenv("DEMO_USER_PASSWORD")

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    if APP_ENV == "production":
        raise RuntimeError("В режиме production необходимо задать переменную окружения SECRET_KEY")
    SECRET_KEY = "dev-only-secret-change-me"
