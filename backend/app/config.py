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
    dodo_payments_api_key: str = ""
    dodo_api_key: str = ""
    dodo_payments_webhook_key: str = ""
    dodo_webhook_secret: str = ""
    dodo_payments_environment: str = ""
    dodo_environment: str = ""

    # Manual Dodo Payments product IDs configured via backend env vars
    dodo_product_starter: str = ""
    dodo_product_pro: str = ""
    dodo_product_business: str = ""
    dodo_product_credits_10: str = ""
    dodo_product_credits_50: str = ""
    dodo_product_credits_150: str = ""
    dodo_product_credits_500: str = ""
    # Backward-compatible aliases during DODO_PRODUCT_PACK_* -> DODO_PRODUCT_CREDITS_* rollout
    dodo_product_pack_10: str = ""
    dodo_product_pack_50: str = ""
    dodo_product_pack_150: str = ""
    dodo_product_pack_500: str = ""

    _KNOWN_DODO_TEST_PRODUCT_IDS: frozenset[str] = frozenset({
        "pdt_0NtPDHi6qgmvg1c5xftc2",  # Starter (Test Mode)
        "pdt_0NtPDHjfXxLyepOR4aXRK",  # Pro (Test Mode)
        "pdt_0NtPDHkiXoBaaYFPivVaH",  # Business (Test Mode)
        "pdt_0NtPDHlpH3Ns1iPubjar1",  # 10 Credits (Test Mode)
        "pdt_0NtPDHmkifiTQaYY2iXyn",  # 50 Credits (Test Mode)
        "pdt_0NtPDHnecc8H0fvyDERCj",  # 150 Credits (Test Mode)
        "pdt_0NtPDHoZzpajAXMPB9OdL",  # 500 Credits (Test Mode)
    })

    _PLACEHOLDER_DODO_PRODUCT_IDS: frozenset[str] = frozenset({
        "pdt_starter_id",
        "pdt_pro_id",
        "pdt_business_id",
        "pdt_credits_10_id",
        "pdt_credits_50_id",
        "pdt_credits_150_id",
        "pdt_credits_500_id",
        "pdt_pack_10_id",
        "pdt_pack_50_id",
        "pdt_pack_150_id",
        "pdt_pack_500_id",
    })

    _DODO_PRODUCT_MAP: dict[tuple[str, str], tuple[str, str, str, str]] = {
        ("subscription", "Starter"): ("dodo_product_starter", "DODO_PRODUCT_STARTER", "", ""),
        ("subscription", "Pro"): ("dodo_product_pro", "DODO_PRODUCT_PRO", "", ""),
        ("subscription", "Business"): ("dodo_product_business", "DODO_PRODUCT_BUSINESS", "", ""),
        (
            "credit_pack",
            "10 Credits",
        ): ("dodo_product_credits_10", "DODO_PRODUCT_CREDITS_10", "dodo_product_pack_10", "DODO_PRODUCT_PACK_10"),
        (
            "credit_pack",
            "50 Credits",
        ): ("dodo_product_credits_50", "DODO_PRODUCT_CREDITS_50", "dodo_product_pack_50", "DODO_PRODUCT_PACK_50"),
        (
            "credit_pack",
            "150 Credits",
        ): ("dodo_product_credits_150", "DODO_PRODUCT_CREDITS_150", "dodo_product_pack_150", "DODO_PRODUCT_PACK_150"),
        (
            "credit_pack",
            "500 Credits",
        ): ("dodo_product_credits_500", "DODO_PRODUCT_CREDITS_500", "dodo_product_pack_500", "DODO_PRODUCT_PACK_500"),
    }

    @property
    def vercel_environment(self) -> str:
        return (os.getenv("VERCEL_ENV") or "").strip().lower()

    @property
    def raw_dodo_environment(self) -> str:
        primary = (
            self.dodo_payments_environment or os.getenv("DODO_PAYMENTS_ENVIRONMENT", "")
        ).strip().lower()
        if primary:
            return primary
        return (self.dodo_environment or os.getenv("DODO_ENVIRONMENT", "")).strip().lower()

    @property
    def has_conflicting_dodo_environments(self) -> bool:
        primary = (
            self.dodo_payments_environment or os.getenv("DODO_PAYMENTS_ENVIRONMENT", "")
        ).strip().lower()
        legacy = (self.dodo_environment or os.getenv("DODO_ENVIRONMENT", "")).strip().lower()
        return bool(primary and legacy and primary != legacy)

    @property
    def resolved_dodo_environment(self) -> str:
        if self.has_conflicting_dodo_environments:
            return "invalid"
        raw = self.raw_dodo_environment
        if raw in {"test_mode", "live_mode"}:
            return raw
        if not raw:
            if self.vercel_environment in {"production", "preview"} or self.environment == "production":
                return "unconfigured"
            return "test_mode"
        return "invalid"

    def validate_dodo_environment(self, *, require_explicit: bool = False) -> str:
        from app.utils.security import ApiServiceError

        if self.has_conflicting_dodo_environments:
            raise ApiServiceError(
                503,
                "INVALID_PAYMENT_ENVIRONMENT",
                "Conflicting DODO_PAYMENTS_ENVIRONMENT and DODO_ENVIRONMENT values are configured.",
            )

        raw = self.raw_dodo_environment
        if raw and raw not in {"test_mode", "live_mode"}:
            raise ApiServiceError(
                503,
                "INVALID_PAYMENT_ENVIRONMENT",
                f"Invalid DODO_PAYMENTS_ENVIRONMENT '{raw}'. Must be 'test_mode' or 'live_mode'.",
            )

        vercel_env = self.vercel_environment
        if not raw:
            if vercel_env in {"production", "preview"} or self.environment == "production" or require_explicit:
                raise ApiServiceError(
                    503,
                    "PAYMENT_ENVIRONMENT_NOT_CONFIGURED",
                    "DODO_PAYMENTS_ENVIRONMENT must be explicitly configured as 'test_mode' or 'live_mode'.",
                )
            mode = "test_mode"
        else:
            mode = raw

        if vercel_env == "preview" and mode != "test_mode":
            raise ApiServiceError(
                503,
                "PAYMENT_ENVIRONMENT_MISMATCH",
                "Vercel preview deployments must run Dodo Payments in 'test_mode', never 'live_mode'.",
            )
        if vercel_env == "production" and mode != "live_mode":
            raise ApiServiceError(
                503,
                "PAYMENT_ENVIRONMENT_MISMATCH",
                "Vercel production deployments must run Dodo Payments in 'live_mode'.",
            )
        return mode

    def validate_dodo_configuration(
        self,
        *,
        require_api_key: bool = True,
        require_webhook_key: bool = False,
        require_explicit_env: bool = False,
        check_products: bool = True,
    ) -> str:
        from app.utils.security import ApiServiceError

        mode = self.validate_dodo_environment(require_explicit=require_explicit_env)
        if require_api_key and not self.resolved_dodo_api_key:
            raise ApiServiceError(
                503,
                "PAYMENT_PROVIDER_NOT_CONFIGURED",
                "Dodo Payments API key (DODO_PAYMENTS_API_KEY) is not configured on the server.",
            )
        if require_webhook_key and not self.resolved_dodo_webhook_secret:
            raise ApiServiceError(
                503,
                "WEBHOOK_SECRET_NOT_CONFIGURED",
                "Dodo Payments webhook key (DODO_PAYMENTS_WEBHOOK_KEY) is not configured on the server.",
            )

        if check_products:
            seen_ids: dict[str, tuple[str, str]] = {}
            for key in self._DODO_PRODUCT_MAP:
                pid = self.resolve_dodo_product_id(key[0], key[1])
                if not pid:
                    continue
                if pid in self._PLACEHOLDER_DODO_PRODUCT_IDS:
                    env_label = self.dodo_product_env_var_name(key[0], key[1])
                    raise ApiServiceError(
                        503,
                        "PAYMENT_PRODUCT_NOT_CONFIGURED",
                        f"Placeholder Dodo product ID detected for '{key[1]}' ({env_label}). Configure a real Dodo product ID.",
                    )
                if mode == "live_mode" and pid in self._KNOWN_DODO_TEST_PRODUCT_IDS:
                    env_label = self.dodo_product_env_var_name(key[0], key[1])
                    raise ApiServiceError(
                        503,
                        "PAYMENT_PRODUCT_MODE_MISMATCH",
                        f"Dodo Test Mode product ID is configured for '{key[1]}' ({env_label}) while running in 'live_mode'.",
                    )
                if pid in seen_ids:
                    prev_key = seen_ids[pid]
                    raise ApiServiceError(
                        503,
                        "DUPLICATE_DODO_PRODUCT_ID",
                        f"Duplicate Dodo product ID '{pid}' configured for both '{prev_key[1]}' and '{key[1]}'. Each product must be unique.",
                    )
                seen_ids[pid] = key
        return mode

    @property
    def dodo_base_url(self) -> str:
        mode = self.resolved_dodo_environment
        if mode == "live_mode":
            return "https://live.dodopayments.com"
        return "https://test.dodopayments.com"

    @property
    def resolved_dodo_api_key(self) -> str:
        return (
            self.dodo_payments_api_key
            or os.getenv("DODO_PAYMENTS_API_KEY", "")
            or self.dodo_api_key
            or os.getenv("DODO_API_KEY", "")
        ).strip()

    @property
    def is_vercel_runtime(self) -> bool:
        return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))

    @property
    def webhook_secret_source(self) -> str:
        if (self.dodo_payments_webhook_key or os.getenv("DODO_PAYMENTS_WEBHOOK_KEY", "")).strip():
            return "dodo_payments_webhook_key"
        if (self.dodo_webhook_secret or os.getenv("DODO_WEBHOOK_SECRET", "")).strip():
            return "dodo_webhook_secret"
        return "missing"

    @property
    def resolved_dodo_webhook_secret(self) -> str:
        raw = (
            self.dodo_payments_webhook_key
            or os.getenv("DODO_PAYMENTS_WEBHOOK_KEY", "")
            or self.dodo_webhook_secret
            or os.getenv("DODO_WEBHOOK_SECRET", "")
        )
        return raw.strip()

    def dodo_product_env_var_name(self, kind: str, item_name: str) -> str:
        entry = self._DODO_PRODUCT_MAP.get((kind, item_name))
        if not entry:
            return ""
        _, primary_env, _, alias_env = entry
        return f"{primary_env} / {alias_env}" if alias_env else primary_env

    def resolve_dodo_product_id(self, kind: str, item_name: str) -> str:
        entry = self._DODO_PRODUCT_MAP.get((kind, item_name))
        if not entry:
            return ""
        primary_attr, primary_env, alias_attr, alias_env = entry
        primary_val = (getattr(self, primary_attr, "") or os.getenv(primary_env, "")).strip()
        if primary_val:
            return primary_val
        if alias_attr and alias_env:
            return (getattr(self, alias_attr, "") or os.getenv(alias_env, "")).strip()
        return ""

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
