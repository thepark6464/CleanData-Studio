import os
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: str = "development"
    allowed_origin: str = "http://localhost:3000"
    allowed_origins: str = ""
    frontend_url: str = ""

    api_key_pepper: str = "dev-only-pepper-change-in-prod"
    download_signing_secret: str = "dev-only-signing-secret-change-in-prod"
    signed_url_ttl_seconds: int = 300

    storage_dir: str = "/tmp/cleandata_storage"
    storage_bucket: str = "cleandata-private"
    max_upload_mb_default: int = 25
    max_rows_default: int = 250_000
    xlsx_max_uncompressed_mb: int = 50
    xlsx_max_entries: int = 200
    rate_limit_per_min: int = 60

    input_retention_hours: int = 24
    output_retention_days: int = 7

    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    database_url: str = ""

    payment_provider: str = "dodo"
    dodo_api_key: str = ""
    dodo_webhook_secret: str = ""
    dodo_environment: str = "test_mode"
    payment_webhook_secret: str = ""

    # Manual Dodo Payments product IDs configured via backend env vars
    dodo_product_starter: str = ""
    dodo_product_pro: str = ""
    dodo_product_business: str = ""
    dodo_product_pack_10: str = ""
    dodo_product_pack_50: str = ""
    dodo_product_pack_150: str = ""
    dodo_product_pack_500: str = ""

    _DODO_PRODUCT_MAP: dict[tuple[str, str], tuple[str, str]] = {
        ("subscription", "Starter"): ("dodo_product_starter", "DODO_PRODUCT_STARTER"),
        ("subscription", "Pro"): ("dodo_product_pro", "DODO_PRODUCT_PRO"),
        ("subscription", "Business"): ("dodo_product_business", "DODO_PRODUCT_BUSINESS"),
        ("credit_pack", "10 Credits"): ("dodo_product_pack_10", "DODO_PRODUCT_PACK_10"),
        ("credit_pack", "50 Credits"): ("dodo_product_pack_50", "DODO_PRODUCT_PACK_50"),
        ("credit_pack", "150 Credits"): ("dodo_product_pack_150", "DODO_PRODUCT_PACK_150"),
        ("credit_pack", "500 Credits"): ("dodo_product_pack_500", "DODO_PRODUCT_PACK_500"),
    }

    @property
    def resolved_dodo_environment(self) -> str:
        raw = (
            self.dodo_environment
            or os.getenv("DODO_ENVIRONMENT", "")
            or os.getenv("DODO_PAYMENTS_ENVIRONMENT", "")
            or "test_mode"
        ).strip().lower()
        return "live_mode" if raw in {"live_mode", "live", "production", "prod"} else "test_mode"

    @property
    def dodo_base_url(self) -> str:
        if self.resolved_dodo_environment == "live_mode":
            return "https://live.dodopayments.com"
        return "https://test.dodopayments.com"

    @property
    def resolved_dodo_api_key(self) -> str:
        return (
            self.dodo_api_key
            or os.getenv("DODO_API_KEY", "")
            or os.getenv("DODO_PAYMENTS_API_KEY", "")
        ).strip()

    @property
    def is_vercel_runtime(self) -> bool:
        return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))

    @property
    def webhook_secret_source(self) -> str:
        if (self.dodo_webhook_secret or os.getenv("DODO_WEBHOOK_SECRET", "")).strip():
            return "dodo_webhook_secret"
        if os.getenv("DODO_PAYMENTS_WEBHOOK_KEY", "").strip():
            return "dodo_payments_webhook_key"
        if (self.payment_webhook_secret or os.getenv("PAYMENT_WEBHOOK_SECRET", "")).strip():
            return "payment_webhook_secret_fallback"
        return "missing"

    @property
    def resolved_dodo_webhook_secret(self) -> str:
        raw = (
            self.dodo_webhook_secret
            or os.getenv("DODO_WEBHOOK_SECRET", "")
            or os.getenv("DODO_PAYMENTS_WEBHOOK_KEY", "")
            or self.payment_webhook_secret
            or os.getenv("PAYMENT_WEBHOOK_SECRET", "")
        )
        return raw.strip()

    def dodo_product_env_var_name(self, kind: str, item_name: str) -> str:
        entry = self._DODO_PRODUCT_MAP.get((kind, item_name))
        return entry[1] if entry else ""

    def resolve_dodo_product_id(self, kind: str, item_name: str) -> str:
        entry = self._DODO_PRODUCT_MAP.get((kind, item_name))
        if not entry:
            return ""
        attr_name, env_name = entry
        return (getattr(self, attr_name, "") or os.getenv(env_name, "")).strip()

    def resolve_catalog_from_dodo_product_id(self, product_id: str | None) -> tuple[str, str] | None:
        cleaned = (product_id or "").strip()
        if not cleaned:
            return None
        for key in self._DODO_PRODUCT_MAP:
            if self.resolve_dodo_product_id(key[0], key[1]) == cleaned:
                return key
        return None

    @property
    def resolved_allowed_origins(self) -> list[str]:
        raw_sources = [
            self.allowed_origin,
            self.allowed_origins or os.getenv("ALLOWED_ORIGINS", ""),
            self.frontend_url or os.getenv("FRONTEND_URL", ""),
        ]
        seen: list[str] = []
        for source in raw_sources:
            for item in source.split(","):
                cleaned = item.strip().rstrip("/")
                if cleaned and cleaned not in seen:
                    seen.append(cleaned)
        return seen

    @property
    def resolved_frontend_origin(self) -> str:
        explicit_frontend = (self.frontend_url or os.getenv("FRONTEND_URL", "")).strip().rstrip("/")
        if explicit_frontend and not explicit_frontend.startswith(("http://localhost", "http://127.0.0.1")):
            return explicit_frontend

        origins = self.resolved_allowed_origins
        non_local = next(
            (o for o in origins if not o.startswith(("http://localhost", "http://127.0.0.1"))),
            "",
        )
        if non_local:
            return non_local

        vercel_env = (os.getenv("VERCEL_ENV") or "").strip().lower()
        if self.environment == "production" or vercel_env == "production":
            prod_host = (os.getenv("VERCEL_PROJECT_PRODUCTION_URL") or "").strip().removeprefix("https://").removeprefix("http://")
            return f"https://{prod_host}" if prod_host else "https://cleandata-studio.vercel.app"

        if vercel_env == "preview":
            preview_host = (os.getenv("VERCEL_URL") or "").strip().removeprefix("https://").removeprefix("http://")
            if preview_host:
                return f"https://{preview_host}"

        return explicit_frontend or (origins[0] if origins else "https://cleandata-studio.vercel.app")

    @property
    def resolved_supabase_url(self) -> str:
        raw = self.supabase_url or os.getenv("SUPABASE_URL", "")
        return raw.strip().rstrip("/")

    @property
    def resolved_supabase_jwt_secret(self) -> str:
        raw = self.supabase_jwt_secret or os.getenv("SUPABASE_JWT_SECRET", "")
        return raw.strip()

    @property
    def resolved_supabase_service_role_key(self) -> str:
        raw = self.supabase_service_role_key or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
        return raw.strip()

    @property
    def jwks_url(self) -> str:
        base = self.resolved_supabase_url
        return f"{base}/auth/v1/.well-known/jwks.json" if base else ""

    @property
    def jwt_issuer(self) -> str:
        base = self.resolved_supabase_url
        return f"{base}/auth/v1" if base else ""

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb_default * 1024 * 1024

    @property
    def xlsx_max_uncompressed_bytes(self) -> int:
        return self.xlsx_max_uncompressed_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
