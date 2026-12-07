"""Хеширование паролей и сессионные токены."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .config import SECRET_KEY, SESSION_TTL_HOURS

_hasher = PasswordHasher()
# Хеш-«пустышка»: при входе с несуществующим email проверка занимает столько же времени,
# что и с существующим, поэтому по скорости ответа нельзя узнать, есть ли такой email.
_DUMMY_HASH = _hasher.hash("dummy-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Проверяет пароль. Если пользователя нет (password_hash is None), всегда возвращает False."""
    try:
        matches = _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return matches and password_hash is not None


def format_time(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%d %H:%M:%S")


def now_string() -> str:
    return format_time(datetime.now(timezone.utc))


def hash_token(token: str) -> str:
    """В базе хранится не сам токен, а его HMAC: утечка базы не даёт готовых сессий."""
    return hmac.new(SECRET_KEY.encode(), token.encode(), hashlib.sha256).hexdigest()


def create_session(db, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires_at = format_time(datetime.now(timezone.utc) + timedelta(hours=SESSION_TTL_HOURS))
    db.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (hash_token(token), user_id, expires_at),
    )
    db.commit()
    return token
