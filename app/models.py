"""Модели входных данных. Все проверки выполняются на сервере, а не только в браузере."""
import re

from pydantic import BaseModel, field_validator

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
PHONE_ALLOWED = re.compile(r"^\+?[\d\s()\-]+$")


def _check_name(value: str) -> str:
    value = value.strip()
    if not 2 <= len(value) <= 50:
        raise ValueError("Имя должно содержать от 2 до 50 символов")
    return value


def _check_email(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 120 or not EMAIL_PATTERN.match(value):
        raise ValueError("Введите корректный email, например ivan@mail.ru")
    return value


class RegisterIn(BaseModel):
    name: str
    email: str
    password: str

    validate_name = field_validator("name")(_check_name)
    validate_email = field_validator("email")(_check_email)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if not 8 <= len(value) <= 128:
            raise ValueError("Пароль должен содержать от 8 до 128 символов")
        return value


class LoginIn(BaseModel):
    email: str
    password: str


class FeedbackIn(BaseModel):
    name: str
    email: str
    message: str

    validate_name = field_validator("name")(_check_name)
    validate_email = field_validator("email")(_check_email)

    @field_validator("message")
    @classmethod
    def check_message(cls, value: str) -> str:
        value = value.strip()
        if not 5 <= len(value) <= 2000:
            raise ValueError("Сообщение должно содержать от 5 до 2000 символов")
        return value


class OrderItemIn(BaseModel):
    product_id: int
    quantity: int

    @field_validator("quantity")
    @classmethod
    def check_quantity(cls, value: int) -> int:
        if not 1 <= value <= 99:
            raise ValueError("Количество должно быть от 1 до 99")
        return value


class OrderIn(BaseModel):
    items: list[OrderItemIn]
    recipient_name: str
    phone: str
    address: str

    validate_recipient = field_validator("recipient_name")(_check_name)

    @field_validator("items")
    @classmethod
    def check_items(cls, value: list[OrderItemIn]) -> list[OrderItemIn]:
        if not 1 <= len(value) <= 50:
            raise ValueError("В заказе должно быть от 1 до 50 позиций")
        return value

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        value = value.strip()
        digits = re.sub(r"\D", "", value)
        if not PHONE_ALLOWED.match(value) or not 10 <= len(digits) <= 15:
            raise ValueError("Введите телефон, например +7 928 123-45-67")
        return value

    @field_validator("address")
    @classmethod
    def check_address(cls, value: str) -> str:
        value = value.strip()
        if not 5 <= len(value) <= 200:
            raise ValueError("Укажите адрес доставки (от 5 до 200 символов)")
        return value
