import base64
import datetime as dt
import hashlib
import hmac
import re
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

import httpx
from standardwebhooks import Webhook

from app.config import Settings
from app.utils.security import ApiServiceError, log_event


_SENSITIVE_KEY_RE = re.compile(
    r"(secret|token|key|password|authorization|credential|signature|passphrase|client_id|app_id)",
    re.I,
)


def _scrub_secret_values(text: str, secret_values: tuple[str, ...]) -> str:
    scrubbed = text
    for secret in secret_values:
        if secret and len(secret) >= 4 and secret in scrubbed:
            scrubbed = scrubbed.replace(secret, "[REDACTED]")
    return scrubbed


def _redact_sensitive(value: Any, secret_values: tuple[str, ...] = ()) -> Any:
    if isinstance(value, dict):
        return {
            str(k): (
                "[REDACTED]"
                if _SENSITIVE_KEY_RE.search(str(k))
                else _redact_sensitive(v, secret_values)
            )
            for k, v in value.items()
        }
    if isinstance(value, list):
        return [_redact_sensitive(item, secret_values) for item in value]
    if isinstance(value, str):
        return _scrub_secret_values(value, secret_values)
    return value


def _safe_dodo_body(resp: httpx.Response, secret_values: tuple[str, ...] = ()) -> Any:
    try:
        parsed = resp.json()
        return _redact_sensitive(parsed, secret_values)
    except Exception:
        text = (resp.text or "").strip()
        return _scrub_secret_values(text, secret_values) if text else "<empty>"


def _to_int_paise(value: Any) -> int | None:
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        return int(round(float(value)))
    except (TypeError, ValueError):
        return None


def _plan_id_for_name(plan_name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", plan_name.strip().lower()).strip("_")
    return f"cleandata_{slug}_monthly"


def _extract_product_id(payload: dict[str, Any]) -> str | None:
    direct = str(payload.get("product_id") or "").strip()
    if direct:
        return direct
    cart = payload.get("product_cart")
    if isinstance(cart, list) and cart and isinstance(cart[0], dict):
        cart_pid = str(cart[0].get("product_id") or "").strip()
        if cart_pid:
            return cart_pid
    return None


@dataclass(frozen=True)
class CheckoutSessionResult:
    provider: str
    kind: str  # 'credit_pack' | 'subscription'
    order_id: str  # CleanData checkout_ref (cd_ord_... / cd_sub_...)
    amount_paise: int
    currency: str
    checkout_url: str
    checkout_session_id: str
    dodo_environment: str = "test_mode"
    subscription_id: str | None = None
    provider_plan_id: str | None = None


@dataclass(frozen=True)
class OrderVerificationResult:
    order_id: str
    order_status: str  # 'PAID' | 'ACTIVE' | 'EXPIRED'
    amount_paise: int
    currency: str
    dodo_payment_id: str | None = None
    checkout_session_id: str | None = None
    product_id: str | None = None
    customer_email: str | None = None
    customer_id: str | None = None
    order_tags: dict[str, Any] | None = None


@dataclass(frozen=True)
class SubscriptionVerificationResult:
    subscription_id: str
    subscription_status: str
    plan_id: str | None = None
    amount_paise: int | None = None
    currency: str = "INR"
    next_schedule_date: str | None = None
    dodo_payment_id: str | None = None
    checkout_session_id: str | None = None
    dodo_customer_id: str | None = None
    customer_email: str | None = None
    customer_id: str | None = None
    subscription_tags: dict[str, Any] | None = None


@dataclass(frozen=True)
class ParsedWebhookEvent:
    domain: str  # 'order' | 'subscription' | 'unknown'
    event_type: str
    event_id: str
    provider_payment_id: str
    status: str  # 'paid' | 'failed' | 'refunded' | 'activated' | 'renewal_paid' | 'payment_failed' | 'canceled' | 'expired' | 'pending'
    payload_meta: dict[str, Any]
    subscription_id: str | None = None
    dodo_payment_id: str | None = None
    amount_paise: int | None = None
    currency: str = "INR"
    next_schedule_date: str | None = None
    checkout_session_id: str | None = None
    checkout_ref: str | None = None
    dodo_product_id: str | None = None
    dodo_customer_id: str | None = None
    customer_email: str | None = None


class PaymentProviderAdapter(ABC):
    provider_name: str

    @abstractmethod
    async def create_order(
        self,
        *,
        user_id: str,
        user_email: str | None,
        customer_phone: str | None,
        item_name: str,
        amount_paise: int,
        currency: str,
        receipt_id: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult: ...

    @abstractmethod
    async def create_subscription(
        self,
        *,
        user_id: str,
        user_email: str | None,
        customer_phone: str | None,
        plan_name: str,
        amount_paise: int,
        currency: str,
        receipt_id: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult: ...

    @abstractmethod
    async def fetch_order_status(
        self,
        order_id: str,
        *,
        session_id: str | None = None,
        dodo_payment_id: str | None = None,
        request_id: str | None = None,
    ) -> OrderVerificationResult: ...

    @abstractmethod
    async def fetch_subscription_status(
        self,
        subscription_id: str,
        *,
        session_id: str | None = None,
        dodo_payment_id: str | None = None,
        request_id: str | None = None,
    ) -> SubscriptionVerificationResult: ...

    @abstractmethod
    async def cancel_subscription(
        self, subscription_id: str, *, request_id: str | None = None
    ) -> dict[str, Any]: ...

    @abstractmethod
    def verify_webhook_signature(
        self,
        raw_body: bytes,
        signature_header: str,
        timestamp_header: str = "",
        webhook_id_header: str = "",
    ) -> bool: ...

    @abstractmethod
    def parse_webhook_event(
        self, payload: dict[str, Any], *, event_id_fallback: str | None = None
    ) -> ParsedWebhookEvent: ...


def _standardwebhooks_verify(
    webhook_secret: str,
    raw_body: bytes,
    signature_header: str,
    timestamp_header: str,
    webhook_id_header: str,
) -> bool:
    sig = (signature_header or "").strip()
    ts = (timestamp_header or "").strip()
    wid = (webhook_id_header or "").strip()
    if not webhook_secret or not sig or not ts or not wid:
        return False
    secret: str | bytes = (
        webhook_secret if webhook_secret.startswith("whsec_") else webhook_secret.encode("utf-8")
    )
    try:
        wh = Webhook(secret)
        wh.verify(
            raw_body,
            {
                "webhook-id": wid,
                "webhook-timestamp": ts,
                "webhook-signature": sig,
            },
            json_parse=False,
        )
        return True
    except Exception:
        return False


def _map_dodo_subscription_status(raw_status: str) -> str:
    norm = (raw_status or "").strip().lower()
    if norm == "active":
        return "ACTIVE"
    if norm in {"cancelled", "canceled"}:
        return "CANCELLED"
    if norm == "expired":
        return "EXPIRED"
    if norm == "on_hold":
        return "ON_HOLD"
    if norm == "failed":
        return "BANK_APPROVAL_FAILED"
    return "INITIALIZED"


class DodoPaymentAdapter(PaymentProviderAdapter):
    """
    Dodo Payments adapter:
      - Hosted Checkout Sessions (POST /checkouts) for both one-time credit packs and monthly subscriptions
      - Pre-configured dashboard products mapped via DODO_PRODUCT_* env vars (never auto-created)
      - Standard Webhooks verification using webhook-id, webhook-timestamp, webhook-signature
    """

    provider_name = "dodo"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.api_key = settings.resolved_dodo_api_key
        self.webhook_secret = settings.resolved_dodo_webhook_secret
        self.env = settings.resolved_dodo_environment
        self.base_url = settings.dodo_base_url
        self.frontend_origin = settings.resolved_frontend_origin

    def _ensure_configured(self) -> None:
        if not self.api_key:
            raise ApiServiceError(
                503,
                "PAYMENT_PROVIDER_NOT_CONFIGURED",
                "Dodo Payments API key (DODO_API_KEY) is not configured on the server.",
            )

    def _headers(self) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
        }

    def _log_dodo_http_error(
        self,
        *,
        method: str,
        endpoint: str,
        resp: httpx.Response,
        request_id: str | None = None,
    ) -> None:
        secret_values = (self.api_key, self.webhook_secret)
        log_event(
            "dodo_api_error",
            request_id or "dodo",
            method=method,
            endpoint=endpoint,
            status_code=resp.status_code,
            dodo_environment=self.env,
            response_body=_safe_dodo_body(resp, secret_values=secret_values),
        )

    async def _create_checkout_session(
        self,
        *,
        kind: str,
        item_name: str,
        amount_paise: int,
        currency: str,
        user_id: str,
        user_email: str | None,
        checkout_ref: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult:
        self._ensure_configured()

        product_id = self.settings.resolve_dodo_product_id(kind, item_name)
        if not product_id:
            env_name = self.settings.dodo_product_env_var_name(kind, item_name)
            raise ApiServiceError(
                503,
                "PAYMENT_PROVIDER_NOT_CONFIGURED",
                f"Dodo product ID for '{item_name}' ({env_name or 'DODO_PRODUCT_*'}) is not configured on the server.",
            )

        return_url = (
            f"{self.frontend_origin}/dashboard/billing"
            f"?kind={kind}&checkout_ref={checkout_ref}"
        )

        metadata: dict[str, str] = {
            "user_id": user_id,
            "kind": kind,
            "item_name": item_name,
            "checkout_ref": checkout_ref,
        }
        if kind == "subscription":
            metadata["plan_name"] = item_name

        payload: dict[str, Any] = {
            "product_cart": [{"product_id": product_id, "quantity": 1}],
            "billing_currency": currency.upper(),
            "return_url": return_url,
            "metadata": metadata,
        }
        if user_email and user_email.strip():
            cleaned_email = user_email.strip()
            payload["customer"] = {
                "email": cleaned_email,
                "name": (cleaned_email.split("@")[0] or "CleanData User")[:60],
            }

        async with httpx.AsyncClient(timeout=20.0) as client:
            endpoint = f"{self.base_url}/checkouts"
            resp = await client.post(
                endpoint,
                headers=self._headers(),
                json=payload,
            )
            if resp.status_code >= 400:
                self._log_dodo_http_error(
                    method="POST",
                    endpoint=endpoint,
                    resp=resp,
                    request_id=request_id,
                )
                raise ApiServiceError(
                    502,
                    "PAYMENT_GATEWAY_ERROR",
                    "Unable to initialize Dodo Payments hosted checkout session.",
                )

            data = resp.json()
            session_id = str(data.get("session_id") or "").strip()
            checkout_url = str(data.get("checkout_url") or "").strip()
            if not session_id or not checkout_url.startswith(("https://", "http://")):
                self._log_dodo_http_error(
                    method="POST",
                    endpoint=endpoint,
                    resp=resp,
                    request_id=request_id,
                )
                raise ApiServiceError(
                    502,
                    "PAYMENT_GATEWAY_ERROR",
                    "Dodo Payments did not return a valid checkout_url and session_id.",
                )

            dodo_sub_id = str(data.get("subscription_id") or "").strip() or None
            return CheckoutSessionResult(
                provider=self.provider_name,
                kind=kind,
                order_id=checkout_ref,
                amount_paise=amount_paise,
                currency=currency.upper(),
                checkout_url=checkout_url,
                checkout_session_id=session_id,
                dodo_environment=self.env,
                subscription_id=dodo_sub_id,
                provider_plan_id=product_id,
            )

    async def create_order(
        self,
        *,
        user_id: str,
        user_email: str | None,
        customer_phone: str | None,
        item_name: str,
        amount_paise: int,
        currency: str,
        receipt_id: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult:
        del customer_phone  # Not required for Dodo hosted checkout
        checkout_ref = f"cd_ord_{receipt_id}"[:45]
        return await self._create_checkout_session(
            kind="credit_pack",
            item_name=item_name,
            amount_paise=amount_paise,
            currency=currency,
            user_id=user_id,
            user_email=user_email,
            checkout_ref=checkout_ref,
            request_id=request_id,
        )

    async def create_subscription(
        self,
        *,
        user_id: str,
        user_email: str | None,
        customer_phone: str | None,
        plan_name: str,
        amount_paise: int,
        currency: str,
        receipt_id: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult:
        del customer_phone  # Not required for Dodo hosted checkout
        checkout_ref = f"cd_sub_{receipt_id}"[:45]
        return await self._create_checkout_session(
            kind="subscription",
            item_name=plan_name,
            amount_paise=amount_paise,
            currency=currency,
            user_id=user_id,
            user_email=user_email,
            checkout_ref=checkout_ref,
            request_id=request_id,
        )

    async def _fetch_json(
        self,
        client: httpx.AsyncClient,
        endpoint: str,
        *,
        not_found_code: str,
        not_found_msg: str,
        err_msg: str,
        request_id: str | None = None,
    ) -> dict[str, Any]:
        resp = await client.get(endpoint, headers=self._headers())
        if resp.status_code == 404:
            self._log_dodo_http_error(
                method="GET",
                endpoint=endpoint,
                resp=resp,
                request_id=request_id,
            )
            raise ApiServiceError(404, not_found_code, not_found_msg)
        if resp.status_code >= 400:
            self._log_dodo_http_error(
                method="GET",
                endpoint=endpoint,
                resp=resp,
                request_id=request_id,
            )
            raise ApiServiceError(502, "PAYMENT_GATEWAY_ERROR", err_msg)
        data = resp.json()
        return data if isinstance(data, dict) else {}

    async def fetch_order_status(
        self,
        order_id: str,
        *,
        session_id: str | None = None,
        dodo_payment_id: str | None = None,
        request_id: str | None = None,
    ) -> OrderVerificationResult:
        self._ensure_configured()

        pay_id = (
            (dodo_payment_id or "").strip()
            or (order_id.strip() if order_id.strip().startswith("pay_") else "")
        )
        sess_id = (
            (session_id or "").strip()
            or (order_id.strip() if order_id.strip().startswith("cks_") else "")
        )

        async with httpx.AsyncClient(timeout=15.0) as client:
            sess_data: dict[str, Any] = {}
            if not pay_id and sess_id:
                sess_data = await self._fetch_json(
                    client,
                    f"{self.base_url}/checkouts/{sess_id}",
                    not_found_code="ORDER_NOT_FOUND",
                    not_found_msg="Dodo checkout session not found.",
                    err_msg="Unable to fetch Dodo checkout session status.",
                    request_id=request_id,
                )
                pay_id = str(sess_data.get("payment_id") or "").strip()
                if not pay_id:
                    pay_status_raw = str(sess_data.get("payment_status") or "").strip().lower()
                    mapped = "EXPIRED" if pay_status_raw in {"failed", "cancelled", "expired"} else "ACTIVE"
                    return OrderVerificationResult(
                        order_id=order_id,
                        order_status=mapped,
                        amount_paise=0,
                        currency="INR",
                        checkout_session_id=sess_id,
                        customer_email=str(sess_data.get("customer_email") or "").strip() or None,
                    )

            if not pay_id:
                raise ApiServiceError(
                    404,
                    "ORDER_NOT_FOUND",
                    "Dodo payment or checkout session identifier not found for this order.",
                )

            pay_data = await self._fetch_json(
                client,
                f"{self.base_url}/payments/{pay_id}",
                not_found_code="ORDER_NOT_FOUND",
                not_found_msg="Dodo payment record not found.",
                err_msg="Unable to verify Dodo payment status.",
                request_id=request_id,
            )

            raw_status = str(pay_data.get("status") or "").strip().lower()
            if raw_status == "succeeded":
                order_status = "PAID"
            elif raw_status in {"failed", "cancelled", "expired"}:
                order_status = "EXPIRED"
            else:
                order_status = "ACTIVE"

            metadata = pay_data.get("metadata") if isinstance(pay_data.get("metadata"), dict) else {}
            customer = pay_data.get("customer") if isinstance(pay_data.get("customer"), dict) else {}
            amount_paise = (
                _to_int_paise(
                    pay_data.get("total_amount")
                    if pay_data.get("total_amount") is not None
                    else pay_data.get("settlement_amount")
                )
                or 0
            )
            currency = str(pay_data.get("currency") or "INR").upper()
            product_id = _extract_product_id(pay_data)
            resolved_sess_id = str(pay_data.get("checkout_session_id") or sess_id or "").strip() or None
            checkout_ref = str(metadata.get("checkout_ref") or order_id).strip()

            return OrderVerificationResult(
                order_id=checkout_ref or pay_id,
                order_status=order_status,
                amount_paise=amount_paise,
                currency=currency,
                dodo_payment_id=str(pay_data.get("payment_id") or pay_id),
                checkout_session_id=resolved_sess_id,
                product_id=product_id,
                customer_email=str(customer.get("email") or sess_data.get("customer_email") or "").strip() or None,
                customer_id=str(customer.get("customer_id") or "").strip() or None,
                order_tags=metadata or None,
            )

    async def fetch_subscription_status(
        self,
        subscription_id: str,
        *,
        session_id: str | None = None,
        dodo_payment_id: str | None = None,
        request_id: str | None = None,
    ) -> SubscriptionVerificationResult:
        self._ensure_configured()

        raw_id = subscription_id.strip()
        resolved_sub_id = raw_id if raw_id.startswith("sub_") else ""
        sess_id = (
            (session_id or "").strip()
            or (raw_id if raw_id.startswith("cks_") else "")
        )
        pay_id = (
            (dodo_payment_id or "").strip()
            or (raw_id if raw_id.startswith("pay_") else "")
        )

        async with httpx.AsyncClient(timeout=15.0) as client:
            sess_data: dict[str, Any] = {}
            pay_data: dict[str, Any] = {}

            if not resolved_sub_id and sess_id:
                sess_data = await self._fetch_json(
                    client,
                    f"{self.base_url}/checkouts/{sess_id}",
                    not_found_code="SUBSCRIPTION_NOT_FOUND",
                    not_found_msg="Dodo checkout session not found.",
                    err_msg="Unable to fetch Dodo checkout session status.",
                    request_id=request_id,
                )
                resolved_sub_id = str(sess_data.get("subscription_id") or "").strip()
                if not pay_id:
                    pay_id = str(sess_data.get("payment_id") or "").strip()

            if not resolved_sub_id and pay_id:
                pay_data = await self._fetch_json(
                    client,
                    f"{self.base_url}/payments/{pay_id}",
                    not_found_code="SUBSCRIPTION_NOT_FOUND",
                    not_found_msg="Dodo payment record not found.",
                    err_msg="Unable to fetch Dodo payment for subscription.",
                    request_id=request_id,
                )
                resolved_sub_id = str(pay_data.get("subscription_id") or "").strip()

            if not resolved_sub_id:
                pay_status_raw = str(
                    pay_data.get("status") or sess_data.get("payment_status") or ""
                ).strip().lower()
                sub_status = (
                    "BANK_APPROVAL_FAILED"
                    if pay_status_raw in {"failed", "cancelled", "expired"}
                    else "INITIALIZED"
                )
                pay_customer = pay_data.get("customer") if isinstance(pay_data.get("customer"), dict) else {}
                pay_meta = pay_data.get("metadata") if isinstance(pay_data.get("metadata"), dict) else {}
                return SubscriptionVerificationResult(
                    subscription_id=raw_id,
                    subscription_status=sub_status,
                    plan_id=_extract_product_id(pay_data),
                    amount_paise=_to_int_paise(pay_data.get("total_amount")),
                    currency=str(pay_data.get("currency") or "INR").upper(),
                    dodo_payment_id=pay_id or None,
                    checkout_session_id=sess_id or None,
                    customer_email=str(
                        pay_customer.get("email") or sess_data.get("customer_email") or ""
                    ).strip() or None,
                    customer_id=str(pay_customer.get("customer_id") or "").strip() or None,
                    subscription_tags=pay_meta or None,
                )

            sub_data = await self._fetch_json(
                client,
                f"{self.base_url}/subscriptions/{resolved_sub_id}",
                not_found_code="SUBSCRIPTION_NOT_FOUND",
                not_found_msg="Dodo subscription not found.",
                err_msg="Unable to verify Dodo subscription status.",
                request_id=request_id,
            )

            mapped_status = _map_dodo_subscription_status(str(sub_data.get("status") or ""))
            customer = sub_data.get("customer") if isinstance(sub_data.get("customer"), dict) else {}
            metadata = sub_data.get("metadata") if isinstance(sub_data.get("metadata"), dict) else {}

            if not pay_id and mapped_status == "ACTIVE":
                try:
                    list_resp = await client.get(
                        f"{self.base_url}/payments",
                        headers=self._headers(),
                        params={"subscription_id": resolved_sub_id, "page_size": "5"},
                    )
                    if list_resp.status_code == 200:
                        body = list_resp.json()
                        rows = body.get("items") if isinstance(body, dict) else (body if isinstance(body, list) else [])
                        if isinstance(rows, list):
                            for row in rows:
                                if isinstance(row, dict) and str(row.get("status") or "").lower() == "succeeded":
                                    pay_id = str(row.get("payment_id") or "").strip()
                                    break
                except httpx.HTTPError:
                    pass

            amount_paise = _to_int_paise(
                sub_data.get("recurring_pre_tax_amount")
                if sub_data.get("recurring_pre_tax_amount") is not None
                else pay_data.get("total_amount")
            )
            dodo_cust_id = str(customer.get("customer_id") or "").strip() or None

            return SubscriptionVerificationResult(
                subscription_id=str(sub_data.get("subscription_id") or resolved_sub_id),
                subscription_status=mapped_status,
                plan_id=_extract_product_id(sub_data),
                amount_paise=amount_paise,
                currency=str(sub_data.get("currency") or "INR").upper(),
                next_schedule_date=str(sub_data.get("next_billing_date") or "").strip() or None,
                dodo_payment_id=pay_id or None,
                checkout_session_id=str(
                    sub_data.get("checkout_session_id") or sess_id or ""
                ).strip() or None,
                dodo_customer_id=dodo_cust_id,
                customer_email=str(
                    customer.get("email") or sess_data.get("customer_email") or ""
                ).strip() or None,
                customer_id=dodo_cust_id,
                subscription_tags=metadata or None,
            )

    async def cancel_subscription(
        self, subscription_id: str, *, request_id: str | None = None
    ) -> dict[str, Any]:
        self._ensure_configured()
        async with httpx.AsyncClient(timeout=15.0) as client:
            endpoint = f"{self.base_url}/subscriptions/{subscription_id}"
            resp = await client.patch(
                endpoint,
                headers=self._headers(),
                json={"status": "cancelled"},
            )
            if resp.status_code >= 400:
                self._log_dodo_http_error(
                    method="PATCH",
                    endpoint=endpoint,
                    resp=resp,
                    request_id=request_id,
                )
                raise ApiServiceError(
                    502,
                    "PAYMENT_GATEWAY_ERROR",
                    "Unable to cancel subscription on Dodo Payments.",
                )
            return resp.json() if resp.content else {"subscription_id": subscription_id, "status": "cancelled"}

    def verify_webhook_signature(
        self,
        raw_body: bytes,
        signature_header: str,
        timestamp_header: str = "",
        webhook_id_header: str = "",
    ) -> bool:
        return _standardwebhooks_verify(
            self.webhook_secret,
            raw_body,
            signature_header,
            timestamp_header,
            webhook_id_header,
        )

    def parse_webhook_event(
        self, payload: dict[str, Any], *, event_id_fallback: str | None = None
    ) -> ParsedWebhookEvent:
        event_type = str(payload.get("type") or payload.get("event") or "").strip().lower()
        event_time = str(payload.get("timestamp") or payload.get("event_time") or "")
        data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        payload_type = str(data.get("payload_type") or "").strip().lower()

        metadata = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}
        customer = data.get("customer") if isinstance(data.get("customer"), dict) else {}

        dodo_product_id = _extract_product_id(data)
        dodo_customer_id = str(customer.get("customer_id") or data.get("customer_id") or "").strip() or None
        customer_email = str(customer.get("email") or "").strip() or None
        checkout_session_id = str(data.get("checkout_session_id") or "").strip() or None
        checkout_ref = str(metadata.get("checkout_ref") or metadata.get("order_id") or "").strip() or None
        dodo_payment_id = str(data.get("payment_id") or "").strip() or None
        subscription_id = str(data.get("subscription_id") or "").strip() or None
        refund_id = str(data.get("refund_id") or "").strip() or None
        currency = str(data.get("currency") or "INR").upper()
        next_schedule_date = str(data.get("next_billing_date") or "").strip() or None

        amount_paise = _to_int_paise(
            data.get("total_amount")
            if data.get("total_amount") is not None
            else (
                data.get("recurring_pre_tax_amount")
                if data.get("recurring_pre_tax_amount") is not None
                else data.get("amount")
            )
        )

        explicit_id = payload.get("event_id") or payload.get("id") or event_id_fallback

        base_meta: dict[str, Any] = {
            "event": event_type,
            "dodo_payment_id": dodo_payment_id,
            "dodo_product_id": dodo_product_id,
            "provider_plan_id": dodo_product_id,
            "dodo_customer_id": dodo_customer_id,
            "checkout_session_id": checkout_session_id,
            "checkout_ref": checkout_ref,
            "subscription_id": subscription_id,
            "refund_id": refund_id,
            "amount_paise": amount_paise,
            "currency": currency,
            "customer_email": customer_email,
            "tag_user_id": str(metadata.get("user_id") or "").strip() or None,
            "item_name": str(metadata.get("item_name") or metadata.get("plan_name") or "").strip() or None,
        }

        # 1. Refund events (credit packs refunded)
        if event_type.startswith("refund.") or payload_type == "refund":
            raw_status = str(data.get("status") or "").strip().lower()
            status = "refunded" if (event_type == "refund.succeeded" or raw_status == "succeeded") else "pending"
            event_id = str(
                explicit_id
                or f"{event_type or 'refund'}:{dodo_payment_id or refund_id}:{event_time}"
            )
            return ParsedWebhookEvent(
                domain="order",
                event_type=event_type or "refund.event",
                event_id=event_id,
                provider_payment_id=dodo_payment_id or checkout_ref or checkout_session_id or "",
                dodo_payment_id=dodo_payment_id,
                status=status,
                amount_paise=amount_paise,
                currency=currency,
                checkout_session_id=checkout_session_id,
                checkout_ref=checkout_ref,
                dodo_product_id=dodo_product_id,
                dodo_customer_id=dodo_customer_id,
                customer_email=customer_email,
                payload_meta=base_meta,
            )

        # 2. Subscription events (includes subscription.* AND payment.* that belong to a subscription)
        if event_type.startswith("subscription.") or payload_type == "subscription" or bool(subscription_id):
            raw_status = str(data.get("status") or "").strip().lower()
            if event_type == "subscription.active":
                normalized_kind = "activated"
            elif event_type in {"subscription.renewed", "payment.succeeded"}:
                normalized_kind = "renewal_paid"
            elif event_type in {"subscription.on_hold", "subscription.failed", "payment.failed"}:
                normalized_kind = "payment_failed"
            elif event_type == "subscription.cancelled":
                normalized_kind = "canceled"
            elif event_type == "subscription.expired":
                normalized_kind = "expired"
            elif raw_status == "active":
                normalized_kind = "activated"
            elif raw_status in {"cancelled", "canceled"}:
                normalized_kind = "canceled"
            elif raw_status == "expired":
                normalized_kind = "expired"
            elif raw_status in {"on_hold", "failed"}:
                normalized_kind = "payment_failed"
            else:
                normalized_kind = "pending"

            event_id = str(
                explicit_id
                or f"{event_type or 'subscription'}:{subscription_id}:{dodo_payment_id or raw_status}:{event_time}"
            )
            return ParsedWebhookEvent(
                domain="subscription",
                event_type=event_type or "subscription.event",
                event_id=event_id,
                provider_payment_id=dodo_payment_id or subscription_id or "",
                subscription_id=subscription_id,
                dodo_payment_id=dodo_payment_id,
                status=normalized_kind,
                amount_paise=amount_paise,
                currency=currency,
                next_schedule_date=next_schedule_date,
                checkout_session_id=checkout_session_id,
                checkout_ref=checkout_ref,
                dodo_product_id=dodo_product_id,
                dodo_customer_id=dodo_customer_id,
                customer_email=customer_email,
                payload_meta=base_meta,
            )

        # 3. One-time payment events
        if event_type.startswith("payment.") or payload_type == "payment":
            raw_status = str(data.get("status") or "").strip().lower()
            if event_type == "payment.succeeded" or raw_status == "succeeded":
                status = "paid"
            elif event_type in {"payment.failed", "payment.cancelled"} or raw_status in {"failed", "cancelled"}:
                status = "failed"
            else:
                status = "pending"

            event_id = str(
                explicit_id
                or f"{event_type or 'payment'}:{dodo_payment_id or checkout_ref or checkout_session_id}:{event_time}"
            )
            return ParsedWebhookEvent(
                domain="order",
                event_type=event_type or "payment.event",
                event_id=event_id,
                provider_payment_id=checkout_ref or dodo_payment_id or checkout_session_id or "",
                dodo_payment_id=dodo_payment_id,
                status=status,
                amount_paise=amount_paise,
                currency=currency,
                checkout_session_id=checkout_session_id,
                checkout_ref=checkout_ref,
                dodo_product_id=dodo_product_id,
                dodo_customer_id=dodo_customer_id,
                customer_email=customer_email,
                payload_meta=base_meta,
            )

        return ParsedWebhookEvent(
            domain="unknown",
            event_type=event_type or "unknown.event",
            event_id=str(explicit_id or f"{event_type or 'unknown'}:{event_time}"),
            provider_payment_id="",
            status="pending",
            payload_meta={"event": event_type},
        )


class TestHmacPaymentAdapter(PaymentProviderAdapter):
    """Deterministic Standard-Webhooks adapter simulating Dodo Payments offline for tests."""

    provider_name = "test_hmac"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.webhook_secret = settings.resolved_dodo_webhook_secret
        self.orders: dict[str, OrderVerificationResult] = {}
        self.subscriptions: dict[str, SubscriptionVerificationResult] = {}
        self.session_to_order: dict[str, str] = {}
        self.session_to_subscription: dict[str, str] = {}
        self.canceled_subscriptions: list[str] = []

    async def create_order(
        self,
        *,
        user_id: str,
        user_email: str | None,
        customer_phone: str | None,
        item_name: str,
        amount_paise: int,
        currency: str,
        receipt_id: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult:
        del customer_phone, receipt_id, request_id
        order_id = f"cd_ord_{uuid.uuid4().hex[:14]}"
        session_id = f"cks_{uuid.uuid4().hex[:16]}"
        product_id = self.settings.resolve_dodo_product_id("credit_pack", item_name) or f"pdt_{re.sub(r'[^a-z0-9]+', '_', item_name.lower()).strip('_')}"
        self.session_to_order[session_id] = order_id
        self.orders[order_id] = OrderVerificationResult(
            order_id=order_id,
            order_status="ACTIVE",
            amount_paise=amount_paise,
            currency=currency,
            checkout_session_id=session_id,
            product_id=product_id,
            customer_email=user_email,
            customer_id=user_id,
            order_tags={
                "user_id": user_id,
                "kind": "credit_pack",
                "item_name": item_name,
                "checkout_ref": order_id,
            },
        )
        return CheckoutSessionResult(
            provider=self.provider_name,
            kind="credit_pack",
            order_id=order_id,
            amount_paise=amount_paise,
            currency=currency,
            checkout_url=f"https://test.checkout.dodopayments.com/session/{session_id}",
            checkout_session_id=session_id,
            dodo_environment="test_mode",
            provider_plan_id=product_id,
        )

    async def create_subscription(
        self,
        *,
        user_id: str,
        user_email: str | None,
        customer_phone: str | None,
        plan_name: str,
        amount_paise: int,
        currency: str,
        receipt_id: str,
        request_id: str | None = None,
    ) -> CheckoutSessionResult:
        del customer_phone, receipt_id, request_id
        sub_id = f"sub_{uuid.uuid4().hex[:14]}"
        session_id = f"cks_{uuid.uuid4().hex[:16]}"
        product_id = self.settings.resolve_dodo_product_id("subscription", plan_name) or _plan_id_for_name(plan_name)
        self.session_to_subscription[session_id] = sub_id
        self.subscriptions[sub_id] = SubscriptionVerificationResult(
            subscription_id=sub_id,
            subscription_status="INITIALIZED",
            plan_id=product_id,
            amount_paise=amount_paise,
            currency=currency,
            checkout_session_id=session_id,
            customer_email=user_email,
            customer_id=user_id,
            subscription_tags={
                "user_id": user_id,
                "kind": "subscription",
                "item_name": plan_name,
                "plan_name": plan_name,
                "checkout_ref": sub_id,
            },
        )
        return CheckoutSessionResult(
            provider=self.provider_name,
            kind="subscription",
            order_id=sub_id,
            subscription_id=sub_id,
            checkout_url=f"https://test.checkout.dodopayments.com/session/{session_id}",
            checkout_session_id=session_id,
            dodo_environment="test_mode",
            provider_plan_id=product_id,
            amount_paise=amount_paise,
            currency=currency,
        )

    async def fetch_order_status(
        self,
        order_id: str,
        *,
        session_id: str | None = None,
        dodo_payment_id: str | None = None,
        request_id: str | None = None,
    ) -> OrderVerificationResult:
        del request_id
        if order_id in self.orders:
            return self.orders[order_id]
        if session_id and session_id in self.session_to_order:
            return self.orders[self.session_to_order[session_id]]
        if order_id in self.session_to_order:
            return self.orders[self.session_to_order[order_id]]
        if dodo_payment_id:
            for res in self.orders.values():
                if res.dodo_payment_id == dodo_payment_id:
                    return res
        raise ApiServiceError(404, "ORDER_NOT_FOUND", "Order not found.")

    async def fetch_subscription_status(
        self,
        subscription_id: str,
        *,
        session_id: str | None = None,
        dodo_payment_id: str | None = None,
        request_id: str | None = None,
    ) -> SubscriptionVerificationResult:
        del request_id
        if subscription_id in self.subscriptions:
            return self.subscriptions[subscription_id]
        if session_id and session_id in self.session_to_subscription:
            return self.subscriptions[self.session_to_subscription[session_id]]
        if subscription_id in self.session_to_subscription:
            return self.subscriptions[self.session_to_subscription[subscription_id]]
        if dodo_payment_id:
            for res in self.subscriptions.values():
                if res.dodo_payment_id == dodo_payment_id:
                    return res
        raise ApiServiceError(404, "SUBSCRIPTION_NOT_FOUND", "Subscription not found.")

    async def cancel_subscription(
        self, subscription_id: str, *, request_id: str | None = None
    ) -> dict[str, Any]:
        del request_id
        self.canceled_subscriptions.append(subscription_id)
        if subscription_id in self.subscriptions:
            cur = self.subscriptions[subscription_id]
            self.subscriptions[subscription_id] = SubscriptionVerificationResult(
                subscription_id=cur.subscription_id,
                subscription_status="CANCELLED",
                plan_id=cur.plan_id,
                amount_paise=cur.amount_paise,
                currency=cur.currency,
                checkout_session_id=cur.checkout_session_id,
                dodo_customer_id=cur.dodo_customer_id,
                customer_email=cur.customer_email,
                customer_id=cur.customer_id,
                subscription_tags=cur.subscription_tags,
            )
        return {"subscription_id": subscription_id, "status": "cancelled"}

    def verify_webhook_signature(
        self,
        raw_body: bytes,
        signature_header: str,
        timestamp_header: str = "",
        webhook_id_header: str = "",
    ) -> bool:
        return _standardwebhooks_verify(
            self.webhook_secret,
            raw_body,
            signature_header,
            timestamp_header,
            webhook_id_header,
        )

    def parse_webhook_event(
        self, payload: dict[str, Any], *, event_id_fallback: str | None = None
    ) -> ParsedWebhookEvent:
        return DodoPaymentAdapter.parse_webhook_event(
            self, payload, event_id_fallback=event_id_fallback  # type: ignore[arg-type]
        )


def sign_standard_webhook(
    webhook_secret: str,
    raw_body: bytes,
    *,
    webhook_id: str | None = None,
    timestamp: dt.datetime | None = None,
) -> dict[str, str]:
    """Helper for offline tests to generate genuine Standard Webhooks headers."""
    wid = webhook_id or f"msg_{uuid.uuid4().hex[:16]}"
    ts_dt = timestamp or dt.datetime.now(dt.timezone.utc)
    if ts_dt.tzinfo is None:
        ts_dt = ts_dt.replace(tzinfo=dt.timezone.utc)
    secret: str | bytes = (
        webhook_secret if webhook_secret.startswith("whsec_") else webhook_secret.encode("utf-8")
    )
    wh = Webhook(secret)
    sig = wh.sign(wid, ts_dt, raw_body)
    return {
        "webhook-id": wid,
        "webhook-timestamp": str(int(ts_dt.timestamp())),
        "webhook-signature": sig,
    }


def get_payment_adapter(settings: Settings) -> PaymentProviderAdapter:
    if settings.payment_provider == "test_hmac" and settings.environment in {"test", "development"}:
        return TestHmacPaymentAdapter(settings)
    return DodoPaymentAdapter(settings)
