from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from .email_delivery import usable_email

PROJECT_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
        hide_input_in_errors=True,
    )

    app_env: Literal["development", "test", "production"] = Field(
        default="development",
        validation_alias="APP_ENV",
    )
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = Field(
        default="INFO",
        validation_alias="LOG_LEVEL",
    )
    database_path: Path = Field(
        default=PROJECT_ROOT / "dnd_planner.db",
        validation_alias="DATABASE_PATH",
    )
    database_url: SecretStr | None = Field(
        default=None,
        validation_alias="DATABASE_URL",
    )
    mutations_enabled: bool = Field(
        default=True,
        validation_alias="MUTATIONS_ENABLED",
    )
    cors_allowed_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ],
        validation_alias="CORS_ALLOWED_ORIGINS",
    )
    clerk_secret_key: SecretStr | None = Field(
        default=None,
        validation_alias="CLERK_SECRET_KEY",
    )
    clerk_authorized_parties: list[str] = Field(
        default_factory=list,
        validation_alias="CLERK_AUTHORIZED_PARTIES",
    )
    email_delivery_enabled: bool = Field(
        default=False, validation_alias="EMAIL_DELIVERY_ENABLED"
    )
    smtp_host: str = Field(default="", validation_alias="SMTP_HOST")
    smtp_port: int = Field(default=587, ge=1, le=65535, validation_alias="SMTP_PORT")
    smtp_starttls: bool = Field(default=True, validation_alias="SMTP_STARTTLS")
    smtp_username: str = Field(default="", validation_alias="SMTP_USERNAME", repr=False)
    smtp_password: SecretStr | None = Field(
        default=None, validation_alias="SMTP_PASSWORD", repr=False
    )
    smtp_from_email: str = Field(default="", validation_alias="SMTP_FROM_EMAIL")
    smtp_from_name: str = Field(
        default="DnD Planner", validation_alias="SMTP_FROM_NAME"
    )
    billing_enabled: bool = Field(default=False, validation_alias="BILLING_ENABLED")
    free_owned_group_limit: int = Field(
        default=2, ge=1, validation_alias="FREE_OWNED_GROUP_LIMIT"
    )
    app_public_url: str = Field(default="", validation_alias="APP_PUBLIC_URL")
    stripe_secret_key: SecretStr | None = Field(
        default=None, validation_alias="STRIPE_SECRET_KEY", repr=False
    )
    stripe_webhook_secret: SecretStr | None = Field(
        default=None, validation_alias="STRIPE_WEBHOOK_SECRET", repr=False
    )
    stripe_price_supporter_monthly: str = Field(
        default="", validation_alias="STRIPE_PRICE_SUPPORTER_MONTHLY"
    )
    stripe_price_supporter_yearly: str = Field(
        default="", validation_alias="STRIPE_PRICE_SUPPORTER_YEARLY"
    )
    stripe_automatic_tax: bool = Field(
        default=False, validation_alias="STRIPE_AUTOMATIC_TAX"
    )
    # Shown on the Account page only; Stripe Checkout charges the price IDs.
    supporter_price_monthly_label: str = Field(
        default="€3.90", validation_alias="SUPPORTER_PRICE_MONTHLY_LABEL"
    )
    supporter_price_yearly_label: str = Field(
        default="€39", validation_alias="SUPPORTER_PRICE_YEARLY_LABEL"
    )
    stripe_gift_url: str = Field(default="", validation_alias="STRIPE_GIFT_URL")

    @model_validator(mode="after")
    def validate_enabled_billing(self) -> "Settings":
        if not self.billing_enabled:
            return self
        for name, secret in (
            ("STRIPE_SECRET_KEY", self.stripe_secret_key),
            ("STRIPE_WEBHOOK_SECRET", self.stripe_webhook_secret),
        ):
            if secret is None or not secret.get_secret_value().strip():
                raise ValueError(f"{name} is required when billing is enabled")
        for name, price in (
            ("STRIPE_PRICE_SUPPORTER_MONTHLY", self.stripe_price_supporter_monthly),
            ("STRIPE_PRICE_SUPPORTER_YEARLY", self.stripe_price_supporter_yearly),
        ):
            if not price.startswith("price_"):
                raise ValueError(f"{name} must be a Stripe price ID")
        parsed = urlsplit(self.app_public_url)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(
                "APP_PUBLIC_URL must be the site's HTTP(S) origin when billing "
                "is enabled"
            )
        if self.app_env == "production" and parsed.scheme != "https":
            raise ValueError("APP_PUBLIC_URL must use HTTPS in production")
        if self.stripe_gift_url:
            gift = urlsplit(self.stripe_gift_url)
            if gift.scheme != "https" or not gift.netloc:
                raise ValueError("STRIPE_GIFT_URL must be an HTTPS Stripe Payment Link")
        self.app_public_url = self.app_public_url.rstrip("/")
        return self

    @model_validator(mode="after")
    def validate_enabled_smtp(self) -> "Settings":
        if not self.email_delivery_enabled:
            return self
        if (
            not self.smtp_host
            or any(char.isspace() for char in self.smtp_host)
            or "/" in self.smtp_host
            or ":" in self.smtp_host
        ):
            raise ValueError("SMTP_HOST must be a hostname")
        if not self.smtp_username.strip() or any(
            char in self.smtp_username for char in "\r\n"
        ):
            raise ValueError("SMTP_USERNAME is required")
        if (
            self.smtp_password is None
            or not self.smtp_password.get_secret_value().strip()
        ):
            raise ValueError("SMTP_PASSWORD is required when email delivery is enabled")
        if usable_email(self.smtp_from_email) is None:
            raise ValueError("SMTP_FROM_EMAIL must be a usable email address")
        if not self.smtp_from_name.strip() or any(
            char in self.smtp_from_name for char in "\r\n"
        ):
            raise ValueError("SMTP_FROM_NAME must be a single-line display name")
        if not self.smtp_starttls:
            raise ValueError("Authenticated email delivery requires SMTP_STARTTLS=true")
        return self

    @field_validator("database_path")
    @classmethod
    def resolve_database_path(cls, value: Path) -> Path:
        path = value.expanduser()
        if not path.is_absolute():
            path = PROJECT_ROOT / path
        path = path.resolve()
        if not path.parent.is_dir():
            raise ValueError("DATABASE_PATH parent directory does not exist")
        return path

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_optional_database_url(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("cors_allowed_origins")
    @classmethod
    def validate_cors_allowed_origins(cls, value: list[str]) -> list[str]:
        origins = [origin.strip().rstrip("/") for origin in value if origin.strip()]
        if not origins:
            raise ValueError("CORS_ALLOWED_ORIGINS must contain at least one origin")
        for origin in origins:
            parsed = urlsplit(origin)
            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.netloc
                or parsed.path
                or parsed.query
                or parsed.fragment
            ):
                raise ValueError(
                    "CORS_ALLOWED_ORIGINS entries must be HTTP(S) origins without paths"
                )
        return origins

    @field_validator("clerk_authorized_parties")
    @classmethod
    def validate_clerk_authorized_parties(cls, value: list[str]) -> list[str]:
        origins = [origin.strip().rstrip("/") for origin in value if origin.strip()]
        for origin in origins:
            parsed = urlsplit(origin)
            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.netloc
                or parsed.path
                or parsed.query
                or parsed.fragment
            ):
                raise ValueError(
                    "CLERK_AUTHORIZED_PARTIES entries must be HTTP(S) origins "
                    "without paths"
                )
        return origins

    def validate_production_clerk_configuration(self) -> None:
        """Reject an incomplete production web-runtime authentication policy."""
        if self.app_env != "production":
            return
        if (
            self.clerk_secret_key is None
            or not self.clerk_secret_key.get_secret_value().strip()
        ):
            raise ValueError("CLERK_SECRET_KEY is required in production")
        if not self.clerk_authorized_parties:
            raise ValueError("CLERK_AUTHORIZED_PARTIES is required in production")


settings = Settings()
