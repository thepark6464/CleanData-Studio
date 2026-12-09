import asyncio
import base64
import datetime as dt
import json
from pathlib import Path
from unittest.mock import patch

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.credits import PACK_CATALOG, PLAN_CATALOG, estimate_credits_for_rows
from app.services.payments import (
    DodoPaymentAdapter,
    OrderVerificationResult,
    SubscriptionVerificationResult,
    sign_standard_webhook,
)
from app.utils.security import ApiServiceError

FIXTURES_DIR = Path(__file__).resolve().parents[2] / "fixtures"
TEST_JWT_SECRET = "test-supabase-jwt-secret-must-be-at-least-32-chars"
TEST_WHSEC_SECRET = "whsec_" + base64.b64encode(b"dodo-payments-test-webhook-secret-32b").decode("ascii")
TEST_PLAIN_SECRET = "test-plain-dodo-webhook-secret-123456"


def _make_jwt(
    user_id: str, email: str = "user@example.com", issuer: str | None = None
) -> str:
    now = dt.datetime.now(dt.timezone.utc)
    claims: dict[str, object] = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "aud": "authenticated",
        "exp": int((now + dt.timedelta(hours=1)).timestamp()),
    }
    if issuer:
        claims["iss"] = issuer
    return jwt.encode(
        claims,
        TEST_JWT_SECRET,
        algorithm="HS256",
    )


def _sign_dodo_webhook(
    raw_body: bytes,
    *,
    secret: str = TEST_WHSEC_SECRET,
    webhook_id: str | None = None,
    timestamp: dt.datetime | None = None,
) -> dict[str, str]:
    headers = sign_standard_webhook(
        secret,
        raw_body,
        webhook_id=webhook_id,
        timestamp=timestamp,
    )
    headers["Content-Type"] = "application/json"
    return headers


def _make_client(tmp_path, *, secret: str = TEST_WHSEC_SECRET) -> TestClient:
    settings = Settings(
        environment="test",
        storage_dir=str(tmp_path),
        supabase_jwt_secret=TEST_JWT_SECRET,
        payment_provider="test_hmac",
        dodo_webhook_secret=secret,
        dodo_product_starter="pdt_starter_test",
        dodo_product_pro="pdt_pro_test",
        dodo_product_business="pdt_business_test",
        dodo_product_pack_10="pdt_pack_10_test",
        dodo_product_pack_50="pdt_pack_50_test",
        dodo_product_pack_150="pdt_pack_150_test",
        dodo_product_pack_500="pdt_pack_500_test",
        rate_limit_per_min=300,
    )
    return TestClient(create_app(settings))


def test_estimate_credits_ceil():
    assert estimate_credits_for_rows(0) == 0
    assert estimate_credits_for_rows(1) == 1
    assert estimate_credits_for_rows(1000) == 1
    assert estimate_credits_for_rows(1001) == 2
    assert estimate_credits_for_rows(2500) == 3


def test_catalog_pricing_and_credit_packs():
    assert PLAN_CATALOG["Free"].monthly_price_paise == 0
    assert PLAN_CATALOG["Starter"].monthly_price_paise == 29900
    assert PLAN_CATALOG["Starter"].monthly_credits == 100
    assert PLAN_CATALOG["Pro"].monthly_price_paise == 79900
    assert PLAN_CATALOG["Pro"].monthly_credits == 500
    assert PLAN_CATALOG["Business"].monthly_price_paise == 199900
    assert PLAN_CATALOG["Business"].monthly_credits == 2000

    assert PACK_CATALOG["10 Credits"].price_paise == 4900
    assert PACK_CATALOG["50 Credits"].price_paise == 14900
    assert PACK_CATALOG["150 Credits"].price_paise == 34900
    assert PACK_CATALOG["500 Credits"].price_paise == 89900


def test_dodo_adapter_environment_urls_and_standardwebhooks_verification():
    test_cfg = Settings(
        environment="test",
        dodo_api_key="dodo_test_key",
        dodo_webhook_secret=TEST_WHSEC_SECRET,
        dodo_environment="test_mode",
    )
    test_adapter = DodoPaymentAdapter(test_cfg)
    assert test_adapter.base_url == "https://test.dodopayments.com"

    live_cfg = Settings(
        environment="production",
        dodo_api_key="dodo_live_key",
        dodo_webhook_secret=TEST_PLAIN_SECRET,
        dodo_environment="live_mode",
    )
    live_adapter = DodoPaymentAdapter(live_cfg)
    assert live_adapter.base_url == "https://live.dodopayments.com"

    payload_bytes = json.dumps(
        {
            "type": "payment.succeeded",
            "timestamp": "2026-06-15T12:20:30Z",
            "data": {
                "payload_type": "Payment",
                "payment_id": "pay_dodo_123",
                "checkout_session_id": "cks_dodo_123",
                "product_cart": [{"product_id": "pdt_pack_50_test", "quantity": 1}],
                "total_amount": 14900,
                "currency": "INR",
                "status": "succeeded",
                "metadata": {
                    "user_id": "u_1",
                    "kind": "credit_pack",
                    "item_name": "50 Credits",
                    "checkout_ref": "cd_ord_123",
                },
                "customer": {"customer_id": "cus_123", "email": "buyer@example.com"},
            },
        }
    ).encode("utf-8")

    # Verify whsec_ base64 secret
    wh_headers = _sign_dodo_webhook(payload_bytes, secret=TEST_WHSEC_SECRET)
    assert test_adapter.verify_webhook_signature(
        payload_bytes,
        wh_headers["webhook-signature"],
        wh_headers["webhook-timestamp"],
        wh_headers["webhook-id"],
    )
    # Missing webhook-id must fail
    assert not test_adapter.verify_webhook_signature(
        payload_bytes,
        wh_headers["webhook-signature"],
        wh_headers["webhook-timestamp"],
        "",
    )
    # Tampered raw body must fail
    assert not test_adapter.verify_webhook_signature(
        payload_bytes + b" ",
        wh_headers["webhook-signature"],
        wh_headers["webhook-timestamp"],
        wh_headers["webhook-id"],
    )
    # Expired timestamp (> 5 mins tolerance) must fail
    stale_headers = _sign_dodo_webhook(
        payload_bytes,
        secret=TEST_WHSEC_SECRET,
        timestamp=dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=15),
    )
    assert not test_adapter.verify_webhook_signature(
        payload_bytes,
        stale_headers["webhook-signature"],
        stale_headers["webhook-timestamp"],
        stale_headers["webhook-id"],
    )

    # Verify plain-string fallback secret also works
    plain_headers = _sign_dodo_webhook(payload_bytes, secret=TEST_PLAIN_SECRET)
    assert live_adapter.verify_webhook_signature(
        payload_bytes,
        plain_headers["webhook-signature"],
        plain_headers["webhook-timestamp"],
        plain_headers["webhook-id"],
    )


def test_dodo_adapter_webhook_payload_parsing_all_events():
    adapter = DodoPaymentAdapter(
        Settings(dodo_api_key="dodo_key", dodo_webhook_secret=TEST_WHSEC_SECRET)
    )

    parsed_pay_ok = adapter.parse_webhook_event(
        {
            "type": "payment.succeeded",
            "data": {
                "payload_type": "Payment",
                "payment_id": "pay_101",
                "checkout_session_id": "cks_101",
                "product_cart": [{"product_id": "pdt_pack_50_test", "quantity": 1}],
                "total_amount": 14900,
                "currency": "INR",
                "status": "succeeded",
                "metadata": {"checkout_ref": "cd_ord_101", "user_id": "u_1", "item_name": "50 Credits"},
            },
        },
        event_id_fallback="msg_pay_101",
    )
    assert parsed_pay_ok.domain == "order"
    assert parsed_pay_ok.status == "paid"
    assert parsed_pay_ok.dodo_payment_id == "pay_101"
    assert parsed_pay_ok.checkout_ref == "cd_ord_101"
    assert parsed_pay_ok.checkout_session_id == "cks_101"
    assert parsed_pay_ok.amount_paise == 14900
    assert parsed_pay_ok.currency == "INR"
    assert parsed_pay_ok.event_id == "msg_pay_101"

    parsed_pay_fail = adapter.parse_webhook_event(
        {
            "type": "payment.failed",
            "data": {
                "payment_id": "pay_102",
                "checkout_session_id": "cks_102",
                "status": "failed",
                "metadata": {"checkout_ref": "cd_ord_102"},
            },
        },
        event_id_fallback="msg_pay_102",
    )
    assert parsed_pay_fail.domain == "order"
    assert parsed_pay_fail.status == "failed"

    parsed_refund = adapter.parse_webhook_event(
        {
            "type": "refund.succeeded",
            "data": {
                "payload_type": "Refund",
                "refund_id": "ref_101",
                "payment_id": "pay_101",
                "amount": 14900,
                "currency": "INR",
                "status": "succeeded",
            },
        },
        event_id_fallback="msg_ref_101",
    )
    assert parsed_refund.domain == "order"
    assert parsed_refund.status == "refunded"
    assert parsed_refund.dodo_payment_id == "pay_101"

    parsed_sub_active = adapter.parse_webhook_event(
        {
            "type": "subscription.active",
            "data": {
                "payload_type": "Subscription",
                "subscription_id": "sub_pro_1",
                "product_id": "pdt_pro_test",
                "recurring_pre_tax_amount": 79900,
                "currency": "INR",
                "status": "active",
                "next_billing_date": "2026-07-15T00:00:00Z",
                "customer": {"customer_id": "cus_1", "email": "pro@example.com"},
                "metadata": {"user_id": "u_pro", "plan_name": "Pro"},
            },
        },
        event_id_fallback="msg_sub_act_1",
    )
    assert parsed_sub_active.domain == "subscription"
    assert parsed_sub_active.subscription_id == "sub_pro_1"
    assert parsed_sub_active.status == "activated"
    assert parsed_sub_active.amount_paise == 79900
    assert parsed_sub_active.dodo_customer_id == "cus_1"

    parsed_sub_renew = adapter.parse_webhook_event(
        {
            "type": "subscription.renewed",
            "data": {
                "subscription_id": "sub_pro_1",
                "product_id": "pdt_pro_test",
                "recurring_pre_tax_amount": 79900,
                "currency": "INR",
                "status": "active",
            },
        },
        event_id_fallback="msg_sub_ren_1",
    )
    assert parsed_sub_renew.domain == "subscription"
    assert parsed_sub_renew.status == "renewal_paid"

    parsed_sub_pay = adapter.parse_webhook_event(
        {
            "type": "payment.succeeded",
            "data": {
                "payment_id": "pay_sub_cycle2",
                "subscription_id": "sub_pro_1",
                "total_amount": 79900,
                "currency": "INR",
                "status": "succeeded",
            },
        },
        event_id_fallback="msg_sub_pay_2",
    )
    assert parsed_sub_pay.domain == "subscription"
    assert parsed_sub_pay.status == "renewal_paid"
    assert parsed_sub_pay.dodo_payment_id == "pay_sub_cycle2"

    for ev, expected_status in (
        ("subscription.on_hold", "payment_failed"),
        ("subscription.failed", "payment_failed"),
        ("subscription.cancelled", "canceled"),
        ("subscription.expired", "expired"),
    ):
        parsed_ev = adapter.parse_webhook_event(
            {"type": ev, "data": {"subscription_id": "sub_pro_1"}},
            event_id_fallback=f"msg_{ev}",
        )
        assert parsed_ev.domain == "subscription"
        assert parsed_ev.status == expected_status

    parsed_unknown = adapter.parse_webhook_event({"type": "webhook.ping", "data": {}})
    assert parsed_unknown.domain == "unknown"


def test_dodo_adapter_missing_product_or_api_key_raises_503():
    no_key_adapter = DodoPaymentAdapter(Settings(dodo_api_key="", dodo_product_starter="pdt_1"))
    with pytest.raises(ApiServiceError) as exc1:
        asyncio.run(
            no_key_adapter.create_order(
                user_id="u1",
                user_email="u1@example.com",
                customer_phone=None,
                item_name="50 Credits",
                amount_paise=14900,
                currency="INR",
                receipt_id="rcpt1",
            )
        )
    assert exc1.value.status_code == 503
    assert exc1.value.code == "PAYMENT_PROVIDER_NOT_CONFIGURED"

    no_prod_adapter = DodoPaymentAdapter(
        Settings(dodo_api_key="dodo_key", dodo_product_pack_50="")
    )
    with pytest.raises(ApiServiceError) as exc2:
        asyncio.run(
            no_prod_adapter.create_order(
                user_id="u1",
                user_email="u1@example.com",
                customer_phone=None,
                item_name="50 Credits",
                amount_paise=14900,
                currency="INR",
                receipt_id="rcpt2",
            )
        )
    assert exc2.value.status_code == 503
    assert exc2.value.code == "PAYMENT_PROVIDER_NOT_CONFIGURED"
    assert "DODO_PRODUCT_PACK_50" in exc2.value.message


def _mock_product_payload(product_id: str) -> dict:
    catalog = {
        "pdt_pack_10_test": {
            "is_recurring": False,
            "price": {"currency": "INR", "price": 4900, "discount": 0, "purchasing_power_parity": False, "type": "one_time_price"},
        },
        "pdt_pack_50_test": {
            "is_recurring": False,
            "price": {"currency": "INR", "price": 14900, "discount": 0, "purchasing_power_parity": False, "type": "one_time_price"},
        },
        "pdt_pro_test": {
            "is_recurring": True,
            "price": {
                "currency": "INR",
                "price": 79900,
                "discount": 0,
                "payment_frequency_count": 1,
                "payment_frequency_interval": "Month",
                "subscription_period_count": 12,
                "subscription_period_interval": "Year",
                "purchasing_power_parity": False,
                "type": "recurring_price",
            },
        },
        "pdt_biz_test": {
            "is_recurring": True,
            "price": {
                "currency": "INR",
                "price": 199900,
                "discount": 0,
                "payment_frequency_count": 1,
                "payment_frequency_interval": "Month",
                "subscription_period_count": 12,
                "subscription_period_interval": "Year",
                "purchasing_power_parity": False,
                "type": "recurring_price",
            },
        },
    }
    entry = catalog.get(product_id, {"is_recurring": False, "price": {"currency": "INR", "price": 14900, "discount": 0, "purchasing_power_parity": False, "type": "one_time_price"}})
    return {
        "brand_id": "brand_test",
        "business_id": "bus_test",
        "created_at": "2026-06-01T00:00:00Z",
        "credit_entitlements": [],
        "entitlements": [],
        "is_recurring": entry["is_recurring"],
        "license_key_enabled": False,
        "metadata": {},
        "price": entry["price"],
        "product_id": product_id,
        "tax_category": "saas",
        "updated_at": "2026-06-01T00:00:00Z",
    }


def test_dodo_checkout_sessions_and_return_url_payload_and_redacted_logging():
    import httpx as real_httpx

    captured: list[tuple[str, dict]] = []
    logged_events: list[tuple[str, dict]] = []

    def _handler(request: real_httpx.Request) -> real_httpx.Response:
        url = str(request.url)
        if request.method == "GET" and "/products/" in url:
            pid = url.rsplit("/products/", 1)[-1].split("?")[0]
            return real_httpx.Response(200, json=_mock_product_payload(pid))
        if request.method == "POST" and url.endswith("/checkouts"):
            payload = json.loads(request.content.decode("utf-8"))
            captured.append((url, payload))
            if payload.get("metadata", {}).get("item_name") == "Business":
                return real_httpx.Response(
                    400,
                    json={
                        "code": "invalid_product",
                        "message": "Invalid secret_dodo_key_12345 on request",
                        "api_key": "secret_dodo_key_12345",
                    },
                )
            idx = len(captured)
            return real_httpx.Response(
                200,
                json={
                    "session_id": f"cks_mock_{idx}",
                    "checkout_url": f"https://test.checkout.dodopayments.com/session/cks_mock_{idx}",
                },
            )
        return real_httpx.Response(404, json={"detail": "Not found"})

    adapter = DodoPaymentAdapter(
        Settings(
            dodo_environment="test_mode",
            dodo_api_key="secret_dodo_key_12345",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
            dodo_product_pack_50="pdt_pack_50_test",
            dodo_product_pro="pdt_pro_test",
            dodo_product_business="pdt_biz_test",
            frontend_url="https://cleandata-studio.vercel.app",
        )
    )

    def _capture_log(event: str, request_id: str, **meta):
        logged_events.append((event, {"request_id": request_id, **meta}))

    from dodopayments import AsyncDodoPayments

    def _build_mock_sdk(mode):
        return AsyncDodoPayments(
            bearer_token=adapter.api_key,
            environment=mode,
            webhook_key=adapter.webhook_secret or None,
            timeout=20.0,
            max_retries=0,
            http_client=real_httpx.AsyncClient(transport=real_httpx.MockTransport(_handler)),
        )

    async def _run():
        with patch.object(adapter, "_build_sdk_client", _build_mock_sdk), patch(
            "app.services.payments.log_event", _capture_log
        ):
            ord_res = await adapter.create_order(
                user_id="u-1",
                user_email="buyer@example.com",
                customer_phone=None,
                item_name="50 Credits",
                amount_paise=14900,
                currency="INR",
                receipt_id="rcpt1",
            )
            sub_res = await adapter.create_subscription(
                user_id="u-1",
                user_email="buyer@example.com",
                customer_phone=None,
                plan_name="Pro",
                amount_paise=79900,
                currency="INR",
                receipt_id="rcpt2",
            )
            with pytest.raises(ApiServiceError) as err_exc:
                await adapter.create_subscription(
                    user_id="u-1",
                    user_email="buyer@example.com",
                    customer_phone=None,
                    plan_name="Business",
                    amount_paise=199900,
                    currency="INR",
                    receipt_id="rcpt3",
                    request_id="req_dodo_err_1",
                )
            return ord_res, sub_res, err_exc

    ord_res, sub_res, err_exc = asyncio.run(_run())
    assert ord_res.checkout_url.startswith("https://test.checkout.dodopayments.com/session/")
    assert ord_res.checkout_session_id == "cks_mock_1"
    assert ord_res.dodo_environment == "test_mode"

    assert sub_res.checkout_session_id == "cks_mock_2"
    assert sub_res.order_id == "cd_sub_rcpt2"

    ord_url, ord_payload = captured[0]
    sub_url, sub_payload = captured[1]
    assert ord_url == "https://test.dodopayments.com/checkouts"
    assert ord_payload["product_cart"] == [{"product_id": "pdt_pack_50_test", "quantity": 1}]
    assert ord_payload["billing_currency"] == "INR"
    assert (
        ord_payload["return_url"]
        == "https://cleandata-studio.vercel.app/dashboard/billing?kind=credit_pack&checkout_ref=cd_ord_rcpt1"
    )
    assert sub_url == "https://test.dodopayments.com/checkouts"
    assert sub_payload["product_cart"] == [{"product_id": "pdt_pro_test", "quantity": 1}]
    assert (
        sub_payload["return_url"]
        == "https://cleandata-studio.vercel.app/dashboard/billing?kind=subscription&checkout_ref=cd_sub_rcpt2"
    )

    assert err_exc.value.status_code == 502
    assert len(logged_events) == 1
    assert logged_events[0][0] == "dodo_api_error"
    assert logged_events[0][1]["response_body"]["api_key"] == "[REDACTED]"
    assert "secret_dodo_key_12345" not in json.dumps(logged_events)


def test_dodo_fetch_session_payment_subscription_and_cancel():
    import httpx as real_httpx

    calls: list[tuple[str, str, dict | None]] = []

    def _handler(request: real_httpx.Request) -> real_httpx.Response:
        url = str(request.url).split("?")[0]
        body_json = json.loads(request.content.decode("utf-8")) if request.content else None
        calls.append((request.method, url, body_json))
        if request.method == "GET" and url.endswith("/checkouts/cks_ord_1"):
            return real_httpx.Response(
                200,
                json={"id": "cks_ord_1", "created_at": "2026-06-01T00:00:00Z", "payment_id": "pay_ord_1"},
            )
        if request.method == "GET" and url.endswith("/payments/pay_ord_1"):
            return real_httpx.Response(
                200,
                json={
                    "payment_id": "pay_ord_1",
                    "billing": {"country": "IN"},
                    "brand_id": "brand_1",
                    "business_id": "bus_1",
                    "created_at": "2026-06-01T00:00:00Z",
                    "digital_products_delivered": False,
                    "disputes": [],
                    "refunds": [],
                    "settlement_amount": 14900,
                    "settlement_currency": "INR",
                    "status": "succeeded",
                    "total_amount": 14900,
                    "currency": "INR",
                    "checkout_session_id": "cks_ord_1",
                    "product_cart": [{"product_id": "pdt_pack_50_test", "quantity": 1}],
                    "customer": {"customer_id": "cus_1", "email": "u@example.com", "name": "U"},
                    "metadata": {"user_id": "u-1", "checkout_ref": "cd_ord_1"},
                },
            )
        if request.method == "GET" and url.endswith("/checkouts/cks_sub_1"):
            return real_httpx.Response(
                200,
                json={
                    "id": "cks_sub_1",
                    "created_at": "2026-06-01T00:00:00Z",
                    "subscription_id": "sub_live_1",
                },
            )
        if request.method == "GET" and url.endswith("/subscriptions/sub_live_1"):
            return real_httpx.Response(
                200,
                json={
                    "subscription_id": "sub_live_1",
                    "status": "active",
                    "product_id": "pdt_pro_test",
                    "quantity": 1,
                    "recurring_pre_tax_amount": 79900,
                    "currency": "INR",
                    "next_billing_date": "2026-07-20T00:00:00Z",
                    "previous_billing_date": "2026-06-20T00:00:00Z",
                    "created_at": "2026-06-20T00:00:00Z",
                    "cancel_at_next_billing_date": False,
                    "on_demand": False,
                    "payment_frequency_count": 1,
                    "payment_frequency_interval": "Month",
                    "subscription_period_count": 12,
                    "subscription_period_interval": "Year",
                    "tax_inclusive": True,
                    "trial_period_days": 0,
                    "addons": [],
                    "billing": {"country": "IN"},
                    "brand_id": "brand_1",
                    "meters": [],
                    "checkout_session_id": "cks_sub_1",
                    "customer": {"customer_id": "cus_1", "email": "u@example.com", "name": "U"},
                    "metadata": {"user_id": "u-1", "plan_name": "Pro"},
                },
            )
        if request.method == "GET" and url.endswith("/payments"):
            return real_httpx.Response(
                200,
                json={
                    "items": [
                        {
                            "payment_id": "pay_sub_1",
                            "status": "succeeded",
                            "brand_id": "brand_1",
                            "created_at": "2026-06-20T00:00:00Z",
                            "currency": "INR",
                            "customer": {"customer_id": "cus_1", "email": "u@example.com", "name": "U"},
                            "digital_products_delivered": False,
                            "has_license_key": False,
                            "metadata": {},
                            "total_amount": 79900,
                        }
                    ]
                },
            )
        if request.method == "PATCH" and url.endswith("/subscriptions/sub_live_1"):
            return real_httpx.Response(
                200,
                json={
                    "subscription_id": "sub_live_1",
                    "status": "cancelled",
                    "product_id": "pdt_pro_test",
                    "quantity": 1,
                    "recurring_pre_tax_amount": 79900,
                    "currency": "INR",
                    "next_billing_date": "2026-07-20T00:00:00Z",
                    "previous_billing_date": "2026-06-20T00:00:00Z",
                    "created_at": "2026-06-20T00:00:00Z",
                    "cancel_at_next_billing_date": False,
                    "on_demand": False,
                    "payment_frequency_count": 1,
                    "payment_frequency_interval": "Month",
                    "subscription_period_count": 12,
                    "subscription_period_interval": "Year",
                    "tax_inclusive": True,
                    "trial_period_days": 0,
                    "addons": [],
                    "billing": {"country": "IN"},
                    "brand_id": "brand_1",
                    "meters": [],
                    "customer": {"customer_id": "cus_1", "email": "u@example.com", "name": "U"},
                    "metadata": {},
                },
            )
        return real_httpx.Response(404, json={})

    adapter = DodoPaymentAdapter(
        Settings(dodo_environment="test_mode", dodo_api_key="dodo_key_1234")
    )

    from dodopayments import AsyncDodoPayments

    def _build_mock_sdk(mode):
        return AsyncDodoPayments(
            bearer_token=adapter.api_key,
            environment=mode,
            webhook_key=adapter.webhook_secret or None,
            timeout=20.0,
            max_retries=0,
            http_client=real_httpx.AsyncClient(transport=real_httpx.MockTransport(_handler)),
        )

    async def _run():
        with patch.object(adapter, "_build_sdk_client", _build_mock_sdk):
            ord_ver = await adapter.fetch_order_status("cd_ord_1", session_id="cks_ord_1")
            sub_ver = await adapter.fetch_subscription_status("cd_sub_1", session_id="cks_sub_1")
            cancel_res = await adapter.cancel_subscription("sub_live_1")
            return ord_ver, sub_ver, cancel_res

    ord_ver, sub_ver, cancel_res = asyncio.run(_run())
    assert ord_ver.order_status == "PAID"
    assert ord_ver.dodo_payment_id == "pay_ord_1"
    assert ord_ver.product_id == "pdt_pack_50_test"
    assert ord_ver.amount_paise == 14900

    assert sub_ver.subscription_id == "sub_live_1"
    assert sub_ver.subscription_status == "ACTIVE"
    assert sub_ver.dodo_payment_id == "pay_sub_1"
    assert sub_ver.plan_id == "pdt_pro_test"
    assert sub_ver.amount_paise == 79900

    assert cancel_res["status"] == "cancelled"
    assert ("PATCH", "https://test.dodopayments.com/subscriptions/sub_live_1", {"status": "cancelled"}) in calls


def test_webhook_api_prefix_and_unknown_event_ping(tmp_path):
    client = _make_client(tmp_path)
    ping_body = json.dumps({"type": "webhook.test", "event_id": "evt_ping_1", "data": {}}).encode("utf-8")
    resp = client.post(
        "/api/v1/webhooks/payments",
        content=ping_body,
        headers=_sign_dodo_webhook(ping_body),
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True
    assert resp.json()["result"]["status"] == "ignored"


def test_all_credit_packs_and_plans_checkout_validation(tmp_path):
    client = _make_client(tmp_path)
    headers = {"Authorization": f"Bearer {_make_jwt('user-catalog-1')}"}

    for pack_name, spec in PACK_CATALOG.items():
        resp = client.post(
            "/v1/billing/checkout",
            json={"kind": "credit_pack", "item_name": pack_name},
            headers=headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["amount_paise"] == spec.price_paise
        assert body["currency"] == "INR"
        assert body["checkout_url"].startswith("https://")
        assert body["checkout_session_id"].startswith("cks_")
        assert body["dodo_environment"] == "test_mode"

    # Free plan cannot be purchased via checkout
    free_resp = client.post(
        "/v1/billing/checkout",
        json={"kind": "subscription", "item_name": "Free"},
        headers=headers,
    )
    assert free_resp.status_code == 422

    for plan_name in ("Starter", "Pro", "Business"):
        plan = PLAN_CATALOG[plan_name]
        resp = client.post(
            "/v1/billing/checkout",
            json={"kind": "subscription", "item_name": plan_name},
            headers=headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["amount_paise"] == plan.monthly_price_paise
        assert body["checkout_url"].startswith("https://")
        assert body["checkout_session_id"].startswith("cks_")
        assert body["dodo_environment"] == "test_mode"


def test_credit_pack_webhook_signature_idempotency_mismatch_and_refund(tmp_path):
    client = _make_client(tmp_path)
    user_id = "user-billing-pack-1"
    headers = {"Authorization": f"Bearer {_make_jwt(user_id)}"}

    # Checkout 50 Credits (Rs 149 = 14900 paise)
    pack_checkout = client.post(
        "/v1/billing/checkout",
        json={"kind": "credit_pack", "item_name": "50 Credits"},
        headers=headers,
    ).json()
    pack_order_id = pack_checkout["order_id"]
    pack_session_id = pack_checkout["checkout_session_id"]

    # 1. Invalid, missing webhook-id, or stale timestamp -> 401
    ok_payload = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_dodo_pack_1",
            "data": {
                "payload_type": "Payment",
                "payment_id": "pay_dodo_50_1",
                "checkout_session_id": pack_session_id,
                "product_cart": [{"product_id": "pdt_pack_50_test", "quantity": 1}],
                "total_amount": 14900,
                "currency": "INR",
                "status": "succeeded",
                "metadata": {"checkout_ref": pack_order_id, "user_id": user_id, "item_name": "50 Credits"},
            },
        }
    ).encode("utf-8")
    valid_hdrs = _sign_dodo_webhook(ok_payload)
    bad_sig = client.post(
        "/v1/webhooks/payments",
        content=ok_payload,
        headers={
            "webhook-id": valid_hdrs["webhook-id"],
            "webhook-timestamp": valid_hdrs["webhook-timestamp"],
            "webhook-signature": "v1,invalid",
        },
    )
    assert bad_sig.status_code == 401
    assert bad_sig.json()["error"]["code"] == "INVALID_WEBHOOK_SIGNATURE"

    missing_id = client.post(
        "/v1/webhooks/payments",
        content=ok_payload,
        headers={
            "webhook-timestamp": valid_hdrs["webhook-timestamp"],
            "webhook-signature": valid_hdrs["webhook-signature"],
        },
    )
    assert missing_id.status_code == 401

    stale_hdrs = _sign_dodo_webhook(
        ok_payload,
        timestamp=dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=10),
    )
    stale_resp = client.post("/v1/webhooks/payments", content=ok_payload, headers=stale_hdrs)
    assert stale_resp.status_code == 401

    # 2. Tampered amount payload (wrong paise) -> does NOT grant credits
    tampered_payload = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_dodo_pack_tampered",
            "data": {
                "payment_id": "pay_dodo_tamper",
                "checkout_session_id": pack_session_id,
                "total_amount": 100,
                "currency": "INR",
                "status": "succeeded",
                "metadata": {"checkout_ref": pack_order_id},
            },
        }
    ).encode("utf-8")
    tamper_resp = client.post(
        "/v1/webhooks/payments",
        content=tampered_payload,
        headers=_sign_dodo_webhook(tampered_payload),
    )
    assert tamper_resp.status_code == 200
    assert tamper_resp.json()["result"]["status"] == "amount_mismatch"
    assert client.get("/v1/billing/summary", headers=headers).json()["wallet"]["purchased_balance"] == 0

    # 3. Valid webhook grants 50 purchased credits
    good_resp = client.post(
        "/v1/webhooks/payments",
        content=ok_payload,
        headers=_sign_dodo_webhook(ok_payload),
    )
    assert good_resp.status_code == 200
    assert good_resp.json()["result"]["status"] == "processed"
    assert client.get("/v1/billing/summary", headers=headers).json()["wallet"]["purchased_balance"] == 50

    # 4. Duplicate webhook event is idempotent (no double-crediting)
    dup_resp = client.post(
        "/v1/webhooks/payments",
        content=ok_payload,
        headers=_sign_dodo_webhook(ok_payload),
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["result"]["status"] == "already_processed"
    assert client.get("/v1/billing/summary", headers=headers).json()["wallet"]["purchased_balance"] == 50

    # 5. Refund webhook marks payment refunded and revokes unspent purchased credits
    refund_payload = json.dumps(
        {
            "type": "refund.succeeded",
            "event_id": "evt_dodo_pack_refund_1",
            "data": {
                "payload_type": "Refund",
                "refund_id": "ref_dodo_7711",
                "payment_id": "pay_dodo_50_1",
                "amount": 14900,
                "currency": "INR",
                "status": "succeeded",
            },
        }
    ).encode("utf-8")
    refund_resp = client.post(
        "/v1/webhooks/payments",
        content=refund_payload,
        headers=_sign_dodo_webhook(refund_payload),
    )
    assert refund_resp.status_code == 200
    summary = client.get("/v1/billing/summary", headers=headers).json()
    assert summary["wallet"]["purchased_balance"] == 0
    assert summary["payments"][0]["status"] == "refunded"


def test_subscription_lifecycle_renewal_upgrade_cancel_and_split_spend(tmp_path):
    client = _make_client(tmp_path)
    user_id = "user-sub-lifecycle-1"
    headers = {"Authorization": f"Bearer {_make_jwt(user_id)}"}

    # 1. Buy 10 Credits pack and verify via session_id
    pack_co = client.post(
        "/v1/billing/checkout",
        json={"kind": "credit_pack", "item_name": "10 Credits"},
        headers=headers,
    ).json()
    pack_order_id = pack_co["order_id"]
    pack_session_id = pack_co["checkout_session_id"]

    client.app.state.payment_adapter.orders[pack_order_id] = OrderVerificationResult(
        order_id=pack_order_id,
        order_status="PAID",
        amount_paise=4900,
        currency="INR",
        dodo_payment_id="pay_ord_10",
        checkout_session_id=pack_session_id,
        product_id="pdt_pack_10_test",
    )
    verify_pack = client.post(
        "/v1/billing/verify",
        json={"kind": "credit_pack", "order_id": pack_order_id, "session_id": pack_session_id},
        headers=headers,
    )
    assert verify_pack.status_code == 200
    assert verify_pack.json()["status"] == "paid"
    assert verify_pack.json()["wallet"]["purchased_balance"] == 10

    # Cross-user verification check must fail (404)
    other_headers = {"Authorization": f"Bearer {_make_jwt('attacker-user')}"}
    cross = client.post(
        "/v1/billing/verify",
        json={"kind": "credit_pack", "order_id": pack_order_id},
        headers=other_headers,
    )
    assert cross.status_code == 404

    # 2. Subscribe to Starter (100 monthly credits, Rs 299)
    starter_co = client.post(
        "/v1/billing/checkout",
        json={"kind": "subscription", "item_name": "Starter"},
        headers=headers,
    ).json()
    starter_sub_id = starter_co["subscription_id"]
    starter_sess_id = starter_co["checkout_session_id"]

    # Activate Starter via subscription.active
    act_body = json.dumps(
        {
            "type": "subscription.active",
            "event_id": "evt_sub_act_1",
            "data": {
                "payload_type": "Subscription",
                "subscription_id": starter_sub_id,
                "checkout_session_id": starter_sess_id,
                "product_id": "pdt_starter_test",
                "recurring_pre_tax_amount": 29900,
                "currency": "INR",
                "status": "active",
                "customer": {"customer_id": "cus_starter_1", "email": "user@example.com"},
            },
        }
    ).encode("utf-8")
    r_act = client.post("/v1/webhooks/payments", content=act_body, headers=_sign_dodo_webhook(act_body))
    assert r_act.status_code == 200
    assert r_act.json()["result"]["credited"] is True

    # Co-firing payment.succeeded within Cycle 1 does NOT double-credit or create a second payment row
    pay1_body = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_sub_pay_cycle1",
            "data": {
                "payload_type": "Payment",
                "payment_id": "pay_sub_cycle1",
                "subscription_id": starter_sub_id,
                "checkout_session_id": starter_sess_id,
                "total_amount": 29900,
                "currency": "INR",
                "status": "succeeded",
            },
        }
    ).encode("utf-8")
    r_pay1 = client.post("/v1/webhooks/payments", content=pay1_body, headers=_sign_dodo_webhook(pay1_body))
    assert r_pay1.status_code == 200
    assert r_pay1.json()["result"]["credited"] is False

    summary = client.get("/v1/billing/summary", headers=headers).json()
    assert summary["subscription"]["plan_name"] == "Starter"
    assert summary["subscription"]["status"] == "active"
    assert summary["wallet"]["subscription_balance"] == 100
    assert summary["wallet"]["purchased_balance"] == 10
    assert summary["wallet"]["total_balance"] == 110

    # 3. Spend 3 credits -> deducts from subscription BEFORE purchased
    rows = ["name,email"] + [f"User {i},user{i}@example.com" for i in range(2500)]
    csv_bytes = "\n".join(rows).encode("utf-8")
    clean_resp = client.post(
        "/v1/clean",
        files={"file": ("big.csv", csv_bytes, "text/csv")},
        headers={**headers, "Idempotency-Key": "job-idem-dodo-1"},
    )
    assert clean_resp.status_code == 200
    after_spend = client.get("/v1/billing/summary", headers=headers).json()
    assert after_spend["wallet"]["subscription_balance"] == 97
    assert after_spend["wallet"]["purchased_balance"] == 10

    # 4. Month 2 renewal: subscription.renewed without payment_id followed within 12h by payment.succeeded
    store = client.app.state.credits
    store.subscriptions[starter_sub_id]["last_credited_at"] = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=30)
    renew_sub_body = json.dumps(
        {
            "type": "subscription.renewed",
            "event_id": "evt_sub_renew_cycle2",
            "data": {
                "subscription_id": starter_sub_id,
                "product_id": "pdt_starter_test",
                "recurring_pre_tax_amount": 29900,
                "currency": "INR",
                "status": "active",
            },
        }
    ).encode("utf-8")
    r_renew = client.post("/v1/webhooks/payments", content=renew_sub_body, headers=_sign_dodo_webhook(renew_sub_body))
    assert r_renew.status_code == 200
    assert r_renew.json()["result"]["credited"] is True
    assert client.get("/v1/billing/summary", headers=headers).json()["wallet"]["subscription_balance"] == 100

    renew_pay_body = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_sub_pay_cycle2",
            "data": {
                "payment_id": "pay_sub_cycle2",
                "subscription_id": starter_sub_id,
                "total_amount": 29900,
                "currency": "INR",
                "status": "succeeded",
            },
        }
    ).encode("utf-8")
    r_renew_pay = client.post("/v1/webhooks/payments", content=renew_pay_body, headers=_sign_dodo_webhook(renew_pay_body))
    assert r_renew_pay.status_code == 200
    assert r_renew_pay.json()["result"]["credited"] is False

    # 5. subscription.on_hold moves subscription to past_due without resetting credits
    fail_body = json.dumps(
        {
            "type": "subscription.on_hold",
            "event_id": "evt_sub_on_hold_cycle3",
            "data": {
                "subscription_id": starter_sub_id,
                "status": "on_hold",
            },
        }
    ).encode("utf-8")
    client.post("/v1/webhooks/payments", content=fail_body, headers=_sign_dodo_webhook(fail_body))
    assert client.get("/v1/billing/summary", headers=headers).json()["subscription"]["status"] == "past_due"

    # 6. Upgrade to Pro (500 monthly credits, Rs 799) -> cancels old Starter subscription automatically
    pro_co = client.post(
        "/v1/billing/checkout",
        json={"kind": "subscription", "item_name": "Pro"},
        headers=headers,
    ).json()
    pro_sub_id = pro_co["subscription_id"]
    pro_sess_id = pro_co["checkout_session_id"]
    client.app.state.payment_adapter.subscriptions[pro_sub_id] = SubscriptionVerificationResult(
        subscription_id=pro_sub_id,
        subscription_status="ACTIVE",
        plan_id="pdt_pro_test",
        amount_paise=79900,
        currency="INR",
        checkout_session_id=pro_sess_id,
    )
    verify_pro = client.post(
        "/v1/billing/verify",
        json={"kind": "subscription", "subscription_id": pro_sub_id},
        headers=headers,
    )
    assert verify_pro.status_code == 200
    assert verify_pro.json()["status"] == "active"
    assert verify_pro.json()["subscription"]["plan_name"] == "Pro"
    assert verify_pro.json()["wallet"]["subscription_balance"] == 500
    assert starter_sub_id in client.app.state.payment_adapter.canceled_subscriptions

    # 7. Cancel active Pro subscription cleanly
    cancel_resp = client.post("/v1/billing/subscription/cancel", headers=headers)
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"
    assert pro_sub_id in client.app.state.payment_adapter.canceled_subscriptions

    # 8. subscription.expired zeros out remaining monthly credits while preserving purchased credits
    exp_body = json.dumps(
        {
            "type": "subscription.expired",
            "event_id": "evt_sub_exp_1",
            "data": {
                "subscription_id": pro_sub_id,
                "status": "expired",
            },
        }
    ).encode("utf-8")
    client.post("/v1/webhooks/payments", content=exp_body, headers=_sign_dodo_webhook(exp_body))
    final_summary = client.get("/v1/billing/summary", headers=headers).json()
    assert final_summary["subscription"]["status"] == "expired"
    assert final_summary["wallet"]["subscription_balance"] == 0
    assert final_summary["wallet"]["purchased_balance"] == 10


def test_failed_job_refunds_reserved_credits_and_rejects_insufficient(tmp_path):
    client = _make_client(tmp_path)
    user_id = "user-refund-2"
    headers = {"Authorization": f"Bearer {_make_jwt(user_id)}"}

    store = client.app.state.credits
    store.grant_subscription_credits(
        user_id,
        "Starter",
        2,
        dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=30),
    )
    store.grant_purchased_credits(user_id, 3, "pay-seed-1")

    big_rows = ["name,email"] + [f"U{i},u{i}@example.com" for i in range(6500)]
    too_expensive = client.post(
        "/v1/clean",
        files={"file": ("too_big.csv", "\n".join(big_rows).encode("utf-8"), "text/csv")},
        headers=headers,
    )
    assert too_expensive.status_code == 402
    assert too_expensive.json()["error"]["code"] == "INSUFFICIENT_CREDITS"

    mid_rows = ["name,email"] + [f"U{i},u{i}@example.com" for i in range(3500)]
    with patch("app.routes.jobs.run_cleaning_pipeline", side_effect=RuntimeError("Simulated failure")):
        failed = client.post(
            "/v1/clean",
            files={"file": ("fail.csv", "\n".join(mid_rows).encode("utf-8"), "text/csv")},
            headers=headers,
        )
    assert failed.status_code == 500

    summary = client.get("/v1/billing/summary", headers=headers).json()
    assert summary["wallet"]["subscription_balance"] == 2
    assert summary["wallet"]["purchased_balance"] == 3
    tx_types = [t["transaction_type"] for t in summary["transactions"]]
    assert "refund" in tx_types


def test_free_plan_daily_server_limit_and_purchased_credit_expiry(tmp_path):
    client = _make_client(tmp_path)
    user_id = "user-free-3"
    headers = {"Authorization": f"Bearer {_make_jwt(user_id)}"}
    csv_bytes = (FIXTURES_DIR / "messy_customers.csv").read_bytes()

    for _ in range(3):
        resp = client.post(
            "/v1/clean",
            files={"file": ("messy.csv", csv_bytes, "text/csv")},
            headers=headers,
        )
        assert resp.status_code == 200

    fourth = client.post(
        "/v1/clean",
        files={"file": ("messy.csv", csv_bytes, "text/csv")},
        headers=headers,
    )
    assert fourth.status_code == 429
    assert fourth.json()["error"]["code"] == "DAILY_JOB_LIMIT_REACHED"

    # Verify both monthly subscription credits AND 365-day purchased credits expire cleanly
    store = client.app.state.credits
    store.grant_subscription_credits(
        "expired-user",
        "Pro",
        500,
        dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=1),
    )
    store.grant_purchased_credits("expired-user", 150, "pay-pack-exp")
    assert store.get_summary("expired-user").wallet.purchased_balance == 150
    store.expire_credits(now=dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=366))
    expired_summary = store.get_summary("expired-user")
    assert expired_summary.wallet.subscription_balance == 0
    assert expired_summary.wallet.purchased_balance == 0


def test_reconcile_missing_subscription_by_tags_and_email_and_reject_unauthorized(tmp_path):
    client = _make_client(tmp_path)
    sub_id = "sub_dodo_7ca9fa3d69e7452c"
    owner_uid = "user-pro-owner-1"
    owner_headers = {"Authorization": f"Bearer {_make_jwt(owner_uid, 'owner@cleandata.test')}"}
    attacker_headers = {"Authorization": f"Bearer {_make_jwt('attacker-2', 'other@cleandata.test')}"}

    # Simulate Dodo subscription present on gateway (with metadata tags) but missing from local DB
    client.app.state.payment_adapter.subscriptions[sub_id] = SubscriptionVerificationResult(
        subscription_id=sub_id,
        subscription_status="ACTIVE",
        plan_id="pdt_pro_test",
        amount_paise=79900,
        currency="INR",
        next_schedule_date="2026-07-20T00:00:00Z",
        dodo_payment_id="pay_dodo_pro_799",
        checkout_session_id="cks_pro_799",
        dodo_customer_id="cus_owner_1",
        customer_email="owner@cleandata.test",
        customer_id="cus_owner_1",
        subscription_tags={"user_id": owner_uid, "plan_name": "Pro"},
    )

    # Another user trying to claim sub_... must receive HTTP 403
    unauth = client.post(
        "/api/v1/billing/verify",
        json={"kind": "subscription", "subscription_id": sub_id},
        headers=attacker_headers,
    )
    assert unauth.status_code == 403

    # Legitimate owner reconciles sub_... cleanly
    reconcile = client.post(
        "/api/v1/billing/verify",
        json={"kind": "subscription", "subscription_id": sub_id},
        headers=owner_headers,
    )
    assert reconcile.status_code == 200
    body = reconcile.json()
    assert body["status"] == "active"
    assert body["subscription"]["plan_name"] == "Pro"
    assert body["subscription"]["provider_subscription_id"] == sub_id
    assert body["wallet"]["subscription_balance"] == 500

    # Payment row was also reconciled so billing history is not empty
    summary = client.get("/api/v1/billing/summary", headers=owner_headers).json()
    assert len(summary["payments"]) == 1
    assert summary["payments"][0]["status"] == "paid"
    assert summary["payments"][0]["amount_paise"] == 79900
    assert summary["payments"][0]["item_name"] == "Pro"

    # Re-calling verify is idempotent
    again = client.post(
        "/api/v1/billing/verify",
        json={"kind": "subscription", "subscription_id": sub_id},
        headers=owner_headers,
    )
    assert again.status_code == 200
    assert again.json()["wallet"]["subscription_balance"] == 500
    assert len(client.get("/api/v1/billing/summary", headers=owner_headers).json()["payments"]) == 1

    # Email fallback reconciliation when metadata tags are absent
    sub_email_id = "sub_email_fallback_1"
    client.app.state.payment_adapter.subscriptions[sub_email_id] = SubscriptionVerificationResult(
        subscription_id=sub_email_id,
        subscription_status="ACTIVE",
        plan_id="pdt_starter_test",
        amount_paise=29900,
        currency="INR",
        customer_email="EmailMatch@CleanData.test",
        subscription_tags=None,
    )
    email_headers = {"Authorization": f"Bearer {_make_jwt('user-email-1', 'emailmatch@cleandata.test')}"}
    rec_email = client.post(
        "/api/v1/billing/verify",
        json={"kind": "subscription", "subscription_id": sub_email_id},
        headers=email_headers,
    )
    assert rec_email.status_code == 200
    assert rec_email.json()["subscription"]["plan_name"] == "Starter"
    assert rec_email.json()["wallet"]["subscription_balance"] == 100


def test_webhook_reconciles_missing_subscription_and_rejects_get_method(tmp_path):
    client = _make_client(tmp_path)
    sub_id = "sub_webhook_reconcile_1"
    uid = "user-wh-rec-1"

    # Direct browser GET on webhook endpoint must remain 405 Method Not Allowed
    get_resp = client.get("/api/v1/webhooks/payments")
    assert get_resp.status_code == 405
    assert get_resp.json()["detail"] == "Method Not Allowed"

    # Dodo has the active Pro subscription even though local DB lost pending rows
    client.app.state.payment_adapter.subscriptions[sub_id] = SubscriptionVerificationResult(
        subscription_id=sub_id,
        subscription_status="ACTIVE",
        plan_id="pdt_pro_test",
        amount_paise=79900,
        currency="INR",
        dodo_payment_id="pay_wh_rec_1",
        checkout_session_id="cks_wh_rec_1",
        customer_email="wh@example.com",
        subscription_tags={"user_id": uid, "plan_name": "Pro"},
    )

    wh_body = json.dumps(
        {
            "type": "subscription.active",
            "event_id": "evt_wh_rec_1",
            "data": {
                "subscription_id": sub_id,
                "checkout_session_id": "cks_wh_rec_1",
                "product_id": "pdt_pro_test",
                "recurring_pre_tax_amount": 79900,
                "currency": "INR",
                "status": "active",
            },
        }
    ).encode("utf-8")
    post_resp = client.post(
        "/api/v1/webhooks/payments",
        content=wh_body,
        headers=_sign_dodo_webhook(wh_body),
    )
    assert post_resp.status_code == 200
    assert post_resp.json()["result"]["status"] == "processed"
    assert post_resp.json()["result"]["credited"] is True

    headers = {"Authorization": f"Bearer {_make_jwt(uid, 'wh@example.com')}"}
    summary = client.get("/api/v1/billing/summary", headers=headers).json()
    assert summary["subscription"]["plan_name"] == "Pro"
    assert summary["wallet"]["subscription_balance"] == 500


def test_reconcile_missing_credit_pack_order_via_verify_and_webhook(tmp_path):
    client = _make_client(tmp_path)
    uid = "user-order-rec-1"
    headers = {"Authorization": f"Bearer {_make_jwt(uid, 'pack@example.com')}"}
    order_id = "cd_ord_missing_db_1"

    client.app.state.payment_adapter.orders[order_id] = OrderVerificationResult(
        order_id=order_id,
        order_status="PAID",
        amount_paise=14900,
        currency="INR",
        dodo_payment_id="pay_ord_missing_1",
        checkout_session_id="cks_ord_missing_1",
        product_id="pdt_pack_50_test",
        customer_email="pack@example.com",
        customer_id=uid,
        order_tags={"user_id": uid, "kind": "credit_pack", "item_name": "50 Credits", "checkout_ref": order_id},
    )

    wh_body = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_ord_missing_1",
            "data": {
                "payment_id": "pay_ord_missing_1",
                "checkout_session_id": "cks_ord_missing_1",
                "product_cart": [{"product_id": "pdt_pack_50_test", "quantity": 1}],
                "total_amount": 14900,
                "currency": "INR",
                "status": "succeeded",
                "metadata": {"user_id": uid, "item_name": "50 Credits", "checkout_ref": order_id},
            },
        }
    ).encode("utf-8")
    wh_resp = client.post(
        "/api/v1/webhooks/payments",
        content=wh_body,
        headers=_sign_dodo_webhook(wh_body),
    )
    assert wh_resp.status_code == 200
    assert wh_resp.json()["result"]["status"] == "processed"

    summary = client.get("/v1/billing/summary", headers=headers).json()
    assert summary["wallet"]["purchased_balance"] == 50

    # Calling /api/v1/billing/verify for another paid missing-row order also reconciles & credits cleanly
    order_id_2 = "cd_ord_missing_db_2"
    client.app.state.payment_adapter.orders[order_id_2] = OrderVerificationResult(
        order_id=order_id_2,
        order_status="PAID",
        amount_paise=4900,
        currency="INR",
        dodo_payment_id="pay_ord_missing_2",
        checkout_session_id="cks_ord_missing_2",
        product_id="pdt_pack_10_test",
        customer_email="pack@example.com",
        customer_id=uid,
        order_tags={"user_id": uid, "kind": "credit_pack", "item_name": "10 Credits", "checkout_ref": order_id_2},
    )
    ver_resp = client.post(
        "/api/v1/billing/verify",
        json={"kind": "credit_pack", "order_id": order_id_2},
        headers=headers,
    )
    assert ver_resp.status_code == 200
    assert ver_resp.json()["status"] == "paid"
    assert ver_resp.json()["wallet"]["purchased_balance"] == 60


def test_verify_rejects_product_and_amount_mismatch(tmp_path):
    client = _make_client(tmp_path)
    uid = "user-mismatch-1"
    headers = {"Authorization": f"Bearer {_make_jwt(uid)}"}

    pack_co = client.post(
        "/v1/billing/checkout",
        json={"kind": "credit_pack", "item_name": "50 Credits"},
        headers=headers,
    ).json()
    order_id = pack_co["order_id"]

    # Product mismatch (Dodo reports 10 Credits product for a 50 Credits checkout)
    client.app.state.payment_adapter.orders[order_id] = OrderVerificationResult(
        order_id=order_id,
        order_status="PAID",
        amount_paise=14900,
        currency="INR",
        dodo_payment_id="pay_mismatch_prod",
        product_id="pdt_pack_10_test",
    )
    bad_prod = client.post(
        "/api/v1/billing/verify",
        json={"kind": "credit_pack", "order_id": order_id},
        headers=headers,
    )
    assert bad_prod.status_code == 409
    assert bad_prod.json()["error"]["code"] == "PAYMENT_PRODUCT_MISMATCH"

    # Amount mismatch
    client.app.state.payment_adapter.orders[order_id] = OrderVerificationResult(
        order_id=order_id,
        order_status="PAID",
        amount_paise=4900,
        currency="INR",
        dodo_payment_id="pay_mismatch_amt",
        product_id="pdt_pack_50_test",
    )
    bad_amt = client.post(
        "/api/v1/billing/verify",
        json={"kind": "credit_pack", "order_id": order_id},
        headers=headers,
    )
    assert bad_amt.status_code == 409
    assert bad_amt.json()["error"]["code"] == "PAYMENT_AMOUNT_MISMATCH"


def test_dodo_cancel_safely_skips_legacy_non_dodo_subscription_id_when_canceling():
    from app.routes.billing import _cancel_superseded_paid_subscriptions
    from app.services.credits import InMemoryCreditStore

    # Ensure historical cd_sub_ rows are NOT forwarded to Dodo PATCH /subscriptions/{id}
    class _SpyDodoAdapter(DodoPaymentAdapter):
        def __init__(self, settings: Settings):
            super().__init__(settings)
            self.called_ids: list[str] = []

        async def cancel_subscription(self, subscription_id: str, *, request_id: str | None = None):
            self.called_ids.append(subscription_id)
            return {"subscription_id": subscription_id, "status": "cancelled"}

    cfg = Settings(dodo_api_key="dodo_key", dodo_environment="test_mode")
    adapter = _SpyDodoAdapter(cfg)
    store = InMemoryCreditStore()
    store.create_pending_subscription(
        user_id="u_legacy",
        plan_name="Starter",
        provider="dodo",
        provider_subscription_id="cd_sub_legacy_123",
    )
    store.subscriptions["cd_sub_legacy_123"]["status"] = "active"
    store.create_pending_subscription(
        user_id="u_legacy",
        plan_name="Starter",
        provider="dodo",
        provider_subscription_id="sub_dodo_old_456",
    )
    store.subscriptions["sub_dodo_old_456"]["status"] = "active"

    class _FakeReq:
        class _App:
            class _State:
                pass
            state = _State()
        app = _App()

    req = _FakeReq()
    req.app.state.credits = store  # type: ignore[attr-defined]
    asyncio.run(
        _cancel_superseded_paid_subscriptions(
            db=None,
            request=req,  # type: ignore[arg-type]
            adapter=adapter,
            user_id="u_legacy",
            keep_subscription_id="sub_dodo_new_789",
            request_id="req_legacy_1",
        )
    )
    assert adapter.called_ids == ["sub_dodo_old_456"]


def test_dodo_return_route_redirects_get_and_post_and_strips_placeholders(tmp_path):
    app = create_app(
        Settings(
            environment="test",
            storage_dir=str(tmp_path),
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
            frontend_url="https://cleandata-studio.vercel.app",
        )
    )
    with TestClient(app) as tc:
        get_resp = tc.get(
            "/api/v1/billing/return?kind=credit_pack&checkout_ref=cd_ord_123&payment_id=pay_123",
            follow_redirects=False,
        )
        assert get_resp.status_code == 303
        assert (
            get_resp.headers["location"]
            == "https://cleandata-studio.vercel.app/dashboard/billing?kind=credit_pack&checkout_ref=cd_ord_123&payment_id=pay_123"
        )

        post_form_resp = tc.post(
            "/api/v1/billing/return",
            data={"kind": "subscription", "subscription_id": "sub_form_999"},
            follow_redirects=False,
        )
        assert post_form_resp.status_code == 303
        assert (
            post_form_resp.headers["location"]
            == "https://cleandata-studio.vercel.app/dashboard/billing?kind=subscription&subscription_id=sub_form_999"
        )

        post_json_resp = tc.post(
            "/api/v1/billing/return",
            json={"order_id": "{order_id}", "subscription_id": "sub_json_777"},
            follow_redirects=False,
        )
        assert post_json_resp.status_code == 303
        assert (
            post_json_resp.headers["location"]
            == "https://cleandata-studio.vercel.app/dashboard/billing?kind=subscription&subscription_id=sub_json_777"
        )


def test_production_environment_fails_closed_without_supabase(tmp_path):
    settings = Settings(
        environment="production",
        storage_dir=str(tmp_path),
        supabase_jwt_secret=TEST_JWT_SECRET,
        supabase_url="",
        supabase_service_role_key="",
        payment_provider="dodo",
        dodo_api_key="dodo_live_key",
        dodo_webhook_secret=TEST_WHSEC_SECRET,
        rate_limit_per_min=300,
    )
    prod_client = TestClient(create_app(settings))
    headers = {"Authorization": f"Bearer {_make_jwt('prod-user-1')}"}

    resp = prod_client.get("/api/v1/billing/summary", headers=headers)
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "BILLING_DATABASE_NOT_CONFIGURED"

    ping_body = json.dumps({"type": "webhook.test", "data": {}}).encode("utf-8")
    wh_resp = prod_client.post(
        "/api/v1/webhooks/payments",
        content=ping_body,
        headers=_sign_dodo_webhook(ping_body),
    )
    assert wh_resp.status_code == 503
    assert wh_resp.json()["error"]["code"] == "BILLING_DATABASE_NOT_CONFIGURED"


def test_production_return_url_and_vercel_fail_closed(monkeypatch, tmp_path):
    prod_cfg = Settings(environment="production", allowed_origin="http://localhost:3000")
    assert prod_cfg.resolved_frontend_origin == "https://cleandata-studio.vercel.app"

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    cfg = Settings(
        environment="development",
        storage_dir=str(tmp_path),
        supabase_jwt_secret=TEST_JWT_SECRET,
        supabase_url="",
        supabase_service_role_key="",
        payment_provider="dodo",
        dodo_webhook_secret=TEST_WHSEC_SECRET,
    )
    assert cfg.is_vercel_runtime is True
    assert cfg.resolved_frontend_origin == "https://cleandata-studio.vercel.app"
    client = TestClient(create_app(cfg))
    resp = client.get(
        "/api/v1/billing/summary",
        headers={"Authorization": f"Bearer {_make_jwt('vercel-user-1')}"},
    )
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "BILLING_DATABASE_NOT_CONFIGURED"


def test_vercel_multi_service_routing_configuration():
    vercel_path = Path(__file__).resolve().parents[2] / "vercel.json"
    cfg = json.loads(vercel_path.read_text(encoding="utf-8"))
    assert cfg["services"]["backend"]["framework"] == "fastapi"
    assert cfg["services"]["backend"]["entrypoint"] == "app.main:app"
    rewrites = cfg["rewrites"]
    sources = [r["source"] for r in rewrites]
    assert "/api" in sources
    assert "/api/(.*)" in sources
    assert sources.index("/api/(.*)") < sources.index("/(.*)")
    api_rule = next(r for r in rewrites if r["source"] == "/api/(.*)")
    assert api_rule["destination"]["service"] == "backend"


def test_billing_summary_handles_nullable_and_legacy_db_rows():
    from app.database import SupabaseServiceClient

    cfg = Settings(
        supabase_url="https://example.supabase.co",
        supabase_service_role_key="service_role_test",
    )
    db = SupabaseServiceClient(cfg)

    class _FakeDbResp:
        def __init__(self, payload):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    class _FakeDbClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            if url.endswith("/credit_wallets"):
                return _FakeDbResp([{"subscription_balance": None, "purchased_balance": None}])
            if url.endswith("/subscriptions"):
                return _FakeDbResp(
                    [
                        {
                            "status": "active",
                            "provider": None,
                            "provider_subscription_id": "sub_dodo_1",
                            "cancel_at_period_end": False,
                            "current_period_end": None,
                            "plans": [
                                {
                                    "name": "Pro",
                                    "monthly_price": None,
                                    "monthly_credits": 500,
                                    "max_file_size_mb": None,
                                    "daily_job_limit": None,
                                    "api_access": True,
                                    "api_rate_limit_per_min": None,
                                }
                            ],
                        }
                    ]
                )
            if url.endswith("/credit_transactions"):
                return _FakeDbResp(
                    [
                        {
                            "id": "tx_1",
                            "amount": 500,
                            "credit_source": None,
                            "transaction_type": "legacy_bonus",
                            "created_at": "2026-01-01T00:00:00Z",
                        }
                    ]
                )
            if url.endswith("/payments"):
                return _FakeDbResp(
                    [
                        {
                            "id": "pay_1",
                            "amount": 79900,
                            "currency": None,
                            "provider": None,
                            "provider_payment_id": "pay_legacy_1",
                            "kind": None,
                            "status": "captured",
                            "created_at": "2026-01-01T00:00:00Z",
                            "credit_packages": None,
                            "plans": {"name": "Pro"},
                        }
                    ]
                )
            return _FakeDbResp([])

    with patch("app.database.httpx.AsyncClient", _FakeDbClient):
        summary = asyncio.run(db.get_billing_summary("user-123"))

    assert summary.wallet.subscription_balance == 0
    assert summary.wallet.purchased_balance == 0
    assert summary.subscription.plan_name == "Pro"
    assert summary.subscription.provider == "system"
    assert summary.subscription.max_file_size_mb == 5
    assert summary.transactions[0].transaction_type == "adjustment"
    assert summary.payments[0].kind == "subscription"
    assert summary.payments[0].status == "paid"
    assert summary.payments[0].item_name == "Pro"


def test_unhandled_exception_returns_structured_json_500():
    uid = "user-500-test"
    token = _make_jwt(uid, "err@example.com")
    headers = {"Authorization": f"Bearer {token}"}
    app = create_app(
        Settings(
            environment="test",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )

    with TestClient(app, raise_server_exceptions=False) as tc:
        with patch.object(
            tc.app.state.credits,
            "get_summary",
            side_effect=RuntimeError("boom"),
        ):
            resp = tc.get("/api/v1/billing/summary", headers=headers)

    assert resp.status_code == 500
    body = resp.json()
    assert body["success"] is False
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "RuntimeError" in body["error"]["message"]


def test_billing_summary_new_user_empty_supabase_returns_free_tier():
    uid = "user-new-free-1"
    token = _make_jwt(uid, "newfree@example.com", issuer="https://example.supabase.co/auth/v1")
    app = create_app(
        Settings(
            environment="production",
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service_role_secret_never_logged",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )

    class _EmptyResp:
        status_code = 200
        content = b"[]"

        def raise_for_status(self):
            return None

        def json(self):
            return []

    class _FakeEmptyClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            return _EmptyResp()

    with TestClient(app) as tc:
        with patch("app.database.httpx.AsyncClient", _FakeEmptyClient):
            resp = tc.get("/api/v1/billing/summary", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["subscription"]["plan_name"] == "Free"
    assert body["subscription"]["status"] == "free"
    assert body["wallet"]["subscription_balance"] == 0
    assert body["wallet"]["purchased_balance"] == 0
    assert body["wallet"]["total_balance"] == 0
    assert body["transactions"] == []
    assert body["payments"] == []


def test_billing_summary_clamps_expired_wallet_credits_lazily():
    from app.database import SupabaseServiceClient

    cfg = Settings(
        supabase_url="https://example.supabase.co",
        supabase_service_role_key="service_role_test",
    )
    db = SupabaseServiceClient(cfg)
    past_iso = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2)).isoformat()
    rpc_calls: list[str] = []

    class _FakeResp:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload
            self.content = json.dumps(payload).encode("utf-8")

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            if url.endswith("/credit_wallets"):
                return _FakeResp(
                    200,
                    [
                        {
                            "subscription_balance": 500,
                            "purchased_balance": 150,
                            "subscription_expires_at": past_iso,
                            "purchased_expires_at": past_iso,
                        }
                    ],
                )
            return _FakeResp(200, [])

        async def post(self, url, **kwargs):
            if "/rpc/expire_credits" in url:
                rpc_calls.append("expire_credits")
                return _FakeResp(200, {"expired_subscriptions": 1})
            return _FakeResp(200, {})

    with patch("app.database.httpx.AsyncClient", _FakeClient):
        summary = asyncio.run(db.get_billing_summary("user-expired-wallet"))

    assert rpc_calls == ["expire_credits"]
    assert summary.wallet.subscription_balance == 0
    assert summary.wallet.purchased_balance == 0
    assert summary.wallet.total_balance == 0


def test_billing_summary_supabase_unavailable_returns_503_and_logs_metadata():
    import httpx as real_httpx

    uid = "user-db-down"
    token = _make_jwt(uid, "down@example.com", issuer="https://example.supabase.co/auth/v1")
    app = create_app(
        Settings(
            environment="production",
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service_role_secret_never_logged",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )
    logged_events: list[tuple[str, dict]] = []

    class _DownClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            raise real_httpx.ConnectError("Connection refused to Supabase")

    def _capture_log(event: str, request_id: str, **fields):
        logged_events.append((event, {"request_id": request_id, **fields}))

    with TestClient(app) as tc:
        with patch("app.database.httpx.AsyncClient", _DownClient), patch(
            "app.utils.security.log_event", side_effect=_capture_log
        ):
            resp = tc.get("/api/v1/billing/summary", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 503
    body = resp.json()
    assert body["success"] is False
    assert body["error"]["code"] == "BILLING_DATABASE_UNAVAILABLE"
    assert body["error"]["request_id"]
    db_err_logs = [f for name, f in logged_events if name == "billing_db_error"]
    assert len(db_err_logs) == 1
    assert db_err_logs[0]["endpoint"] == "/api/v1/billing/summary"
    assert db_err_logs[0]["user_id"] == uid
    assert db_err_logs[0]["operation"] == "get_billing_summary"
    assert db_err_logs[0]["db_error_code"] == "ConnectError"
    assert "service_role_secret_never_logged" not in json.dumps(db_err_logs)


def test_billing_summary_missing_migration_returns_503_migration_missing():
    uid = "user-missing-mig"
    token = _make_jwt(uid, "mig@example.com", issuer="https://example.supabase.co/auth/v1")
    app = create_app(
        Settings(
            environment="production",
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service_role_secret_never_logged",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )
    logged_events: list[tuple[str, dict]] = []

    class _MissingTableResp:
        status_code = 404
        content = b'{"code":"PGRST205","message":"Could not find the table \'public.credit_wallets\' in the schema cache"}'
        text = content.decode("utf-8")

        def json(self):
            return json.loads(self.text)

    class _MissingTableClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            return _MissingTableResp()

    def _capture_log(event: str, request_id: str, **fields):
        logged_events.append((event, {"request_id": request_id, **fields}))

    with TestClient(app) as tc:
        with patch("app.database.httpx.AsyncClient", _MissingTableClient), patch(
            "app.utils.security.log_event", side_effect=_capture_log
        ):
            resp = tc.get("/api/v1/billing/summary", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 503
    body = resp.json()
    assert body["error"]["code"] == "BILLING_MIGRATION_MISSING"
    db_err_logs = [f for name, f in logged_events if name == "billing_db_error"]
    assert db_err_logs[0]["db_error_code"] == "PGRST205"
    assert db_err_logs[0]["operation"] == "select_credit_wallets"


def test_billing_summary_supabase_auth_rejected_returns_503_auth_error():
    uid = "user-db-auth"
    token = _make_jwt(uid, "dbauth@example.com", issuer="https://example.supabase.co/auth/v1")
    app = create_app(
        Settings(
            environment="production",
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="bad_service_role_secret",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )

    class _AuthErrResp:
        status_code = 401
        content = b'{"code":"401","message":"Invalid API key"}'
        text = '{"code":"401","message":"Invalid API key"}'

        def json(self):
            return {"code": "401", "message": "Invalid API key"}

    class _AuthErrClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            return _AuthErrResp()

    with TestClient(app) as tc:
        with patch("app.database.httpx.AsyncClient", _AuthErrClient):
            resp = tc.get("/api/v1/billing/summary", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "BILLING_DATABASE_AUTH_ERROR"


def test_billing_summary_invalid_token_returns_401():
    app = create_app(
        Settings(
            environment="test",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )
    with TestClient(app) as tc:
        resp = tc.get(
            "/api/v1/billing/summary",
            headers={"Authorization": "Bearer not-a-valid-jwt"},
        )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "INVALID_TOKEN"


def test_credits_endpoint_missing_migration_returns_503():
    uid = "user-credits-mig"
    token = _make_jwt(uid, "creditsmig@example.com", issuer="https://example.supabase.co/auth/v1")
    app = create_app(
        Settings(
            environment="production",
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service_role_secret",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )

    class _MissingTableResp:
        status_code = 400
        content = b'{"code":"42P01","message":"relation \\"public.credit_wallets\\" does not exist"}'
        text = content.decode("utf-8")

        def json(self):
            return json.loads(self.text)

    class _MissingTableClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            return _MissingTableResp()

    with TestClient(app) as tc:
        with patch("app.database.httpx.AsyncClient", _MissingTableClient):
            resp = tc.get("/api/v1/credits", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "BILLING_MIGRATION_MISSING"


def test_subscription_cycle1_payment_dedup_and_month2_renewal(tmp_path):
    app = create_app(
        Settings(
            environment="test",
            storage_dir=str(tmp_path),
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )
    store = app.state.credits
    uid = "user-cycle1-dedup"
    sub_id = "sub_dodo_cycle1_test"
    sess_id = "cks_cycle1_test"
    store.create_pending_payment(
        user_id=uid,
        amount_paise=79900,
        currency="INR",
        provider="dodo",
        provider_payment_id="cd_sub_cycle1_ref",
        checkout_session_id=sess_id,
        kind="subscription",
        item_name="Pro",
    )

    res1 = store.process_subscription_event(
        provider="dodo",
        event_id="evt_sub_act_1",
        subscription_id=sub_id,
        event_kind="activated",
        provider_payment_id=None,
        amount_paise=79900,
        currency="INR",
        payload_meta={"checkout_session_id": sess_id, "checkout_ref": "cd_sub_cycle1_ref"},
    )
    assert res1["credited"] is True

    res2 = store.process_subscription_event(
        provider="dodo",
        event_id="evt_sub_pay_1",
        subscription_id=sub_id,
        event_kind="renewal_paid",
        provider_payment_id="pay_dodo_cycle1",
        amount_paise=79900,
        currency="INR",
        payload_meta={"checkout_session_id": sess_id, "checkout_ref": "cd_sub_cycle1_ref"},
    )
    assert res2["credited"] is False

    summary_cycle1 = store.get_summary(uid)
    assert summary_cycle1.wallet.subscription_balance == 500
    assert len(summary_cycle1.payments) == 1
    assert summary_cycle1.payments[0].status == "paid"

    # Simulate Month 2 billing cycle (> 12 hours after Cycle 1)
    store.subscriptions[sub_id]["last_credited_at"] = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=30)
    res3 = store.process_subscription_event(
        provider="dodo",
        event_id="evt_sub_pay_2",
        subscription_id=sub_id,
        event_kind="renewal_paid",
        provider_payment_id="pay_dodo_cycle2",
        amount_paise=79900,
        currency="INR",
    )
    assert res3["credited"] is True
    summary_cycle2 = store.get_summary(uid)
    assert len(summary_cycle2.payments) == 2


def test_api_keys_route_maps_supabase_failure_to_503():
    uid = "user-apikeys-db-err"
    token = _make_jwt(uid, "apikeysdb@example.com", issuer="https://example.supabase.co/auth/v1")
    app = create_app(
        Settings(
            environment="production",
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="bad_service_role_secret",
            supabase_jwt_secret=TEST_JWT_SECRET,
            payment_provider="test_hmac",
            dodo_webhook_secret=TEST_WHSEC_SECRET,
        )
    )

    class _AuthErrResp:
        status_code = 401
        content = b'{"code":"401","message":"Invalid API key"}'
        text = '{"code":"401","message":"Invalid API key"}'

        def json(self):
            return {"code": "401", "message": "Invalid API key"}

    class _AuthErrClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            return _AuthErrResp()

    with TestClient(app) as tc:
        with patch("app.database.httpx.AsyncClient", _AuthErrClient):
            resp = tc.get("/api/v1/api-keys", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "BILLING_DATABASE_AUTH_ERROR"


# ---------------------------------------------------------------------------
# Comprehensive Dodo Payments Environment, Catalog, Webhook & SQL Hardening Tests
# ---------------------------------------------------------------------------


def test_dodo_environment_var_precedence_conflicts_and_vercel_guardrails(monkeypatch):
    # 1. Canonical DODO_PAYMENTS_* vars resolve cleanly
    cfg = Settings(
        environment="production",
        dodo_payments_environment="live_mode",
        dodo_payments_api_key="dodo_live_secret",
        dodo_payments_webhook_key=TEST_WHSEC_SECRET,
        dodo_product_starter="pdt_live_starter",
        dodo_product_pro="pdt_live_pro",
        dodo_product_business="pdt_live_business",
        dodo_product_credits_10="pdt_live_c10",
        dodo_product_credits_50="pdt_live_c50",
        dodo_product_credits_150="pdt_live_c150",
        dodo_product_credits_500="pdt_live_c500",
    )
    assert cfg.validate_dodo_configuration(require_webhook_key=True) == "live_mode"
    assert cfg.dodo_base_url == "https://live.dodopayments.com"
    assert cfg.resolve_dodo_product_id("credit_pack", "50 Credits") == "pdt_live_c50"

    # 2. Invalid DODO_PAYMENTS_ENVIRONMENT fails closed
    bad_env_cfg = Settings(
        dodo_payments_environment="staging",
        dodo_payments_api_key="dodo_key",
    )
    with pytest.raises(ApiServiceError) as exc_bad_env:
        bad_env_cfg.validate_dodo_configuration()
    assert exc_bad_env.value.status_code == 503
    assert exc_bad_env.value.code == "INVALID_PAYMENT_ENVIRONMENT"

    # 3. Conflicting canonical + alias environment fails closed
    conflict_cfg = Settings(
        dodo_payments_environment="test_mode",
        dodo_environment="live_mode",
        dodo_payments_api_key="dodo_key",
    )
    with pytest.raises(ApiServiceError) as exc_conflict:
        conflict_cfg.validate_dodo_configuration()
    assert exc_conflict.value.status_code == 503
    assert exc_conflict.value.code == "INVALID_PAYMENT_ENVIRONMENT"

    # 4. Vercel Preview rejects live_mode; accepts test_mode
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "preview")
    preview_live = Settings(
        environment="production",
        dodo_payments_environment="live_mode",
        dodo_payments_api_key="dodo_key",
    )
    with pytest.raises(ApiServiceError) as exc_preview:
        preview_live.validate_dodo_configuration()
    assert exc_preview.value.code == "PAYMENT_ENVIRONMENT_MISMATCH"

    preview_test = Settings(
        environment="production",
        dodo_payments_environment="test_mode",
        dodo_payments_api_key="dodo_test_key",
        dodo_product_credits_10="pdt_0NtPDHlpH3Ns1iPubjar1",
    )
    assert preview_test.validate_dodo_configuration() == "test_mode"

    # 5. Vercel Production rejects test_mode & rejects Test Mode product IDs in live_mode
    monkeypatch.setenv("VERCEL_ENV", "production")
    prod_test = Settings(
        environment="production",
        dodo_payments_environment="test_mode",
        dodo_payments_api_key="dodo_test_key",
    )
    with pytest.raises(ApiServiceError) as exc_prod_test:
        prod_test.validate_dodo_configuration()
    assert exc_prod_test.value.code == "PAYMENT_ENVIRONMENT_MISMATCH"

    prod_with_test_pdt = Settings(
        environment="production",
        dodo_payments_environment="live_mode",
        dodo_payments_api_key="dodo_live_key",
        dodo_product_starter="pdt_0NtPDHi6qgmvg1c5xftc2",
    )
    with pytest.raises(ApiServiceError) as exc_test_pdt:
        prod_with_test_pdt.validate_dodo_configuration()
    assert exc_test_pdt.value.code == "PAYMENT_PRODUCT_MODE_MISMATCH"

    # 6. Duplicate & placeholder product IDs rejected
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    dup_cfg = Settings(
        dodo_payments_environment="test_mode",
        dodo_payments_api_key="dodo_test_key",
        dodo_product_starter="pdt_same_id",
        dodo_product_pro="pdt_same_id",
    )
    with pytest.raises(ApiServiceError) as exc_dup:
        dup_cfg.validate_dodo_configuration()
    assert exc_dup.value.code == "DUPLICATE_DODO_PRODUCT_ID"

    placeholder_cfg = Settings(
        dodo_payments_environment="test_mode",
        dodo_payments_api_key="dodo_test_key",
        dodo_product_pro="pdt_pro_id",
    )
    with pytest.raises(ApiServiceError) as exc_placeholder:
        placeholder_cfg.validate_dodo_configuration()
    assert exc_placeholder.value.code == "PAYMENT_PRODUCT_NOT_CONFIGURED"

    # 7. TestHmacPaymentAdapter is NEVER used on Vercel even if payment_provider="test_hmac"
    from app.services.payments import get_payment_adapter

    vercel_adapter = get_payment_adapter(
        Settings(environment="development", payment_provider="test_hmac", dodo_payments_environment="test_mode")
    )
    assert isinstance(vercel_adapter, DodoPaymentAdapter)


def test_dodo_catalog_product_integrity_checks_and_unauthenticated_checkout(tmp_path):
    import httpx as real_httpx

    # Unauthenticated checkout returns 401
    client = _make_client(tmp_path)
    unauth = client.post(
        "/api/v1/billing/checkout",
        json={"kind": "credit_pack", "item_name": "10 Credits"},
    )
    assert unauth.status_code == 401

    scenarios = [
        (
            "wrong_currency",
            {"is_recurring": False, "price": {"currency": "USD", "price": 14900, "discount": 0, "purchasing_power_parity": False, "type": "one_time_price"}},
            "credit_pack",
            "50 Credits",
            14900,
            409,
            "PAYMENT_PRODUCT_CURRENCY_MISMATCH",
        ),
        (
            "wrong_price",
            {"is_recurring": False, "price": {"currency": "INR", "price": 99900, "discount": 0, "purchasing_power_parity": False, "type": "one_time_price"}},
            "credit_pack",
            "50 Credits",
            14900,
            409,
            "PAYMENT_PRODUCT_AMOUNT_MISMATCH",
        ),
        (
            "recurring_for_pack",
            {
                "is_recurring": True,
                "price": {
                    "currency": "INR",
                    "price": 14900,
                    "discount": 0,
                    "payment_frequency_count": 1,
                    "payment_frequency_interval": "Month",
                    "subscription_period_count": 12,
                    "subscription_period_interval": "Year",
                    "purchasing_power_parity": False,
                    "type": "recurring_price",
                },
            },
            "credit_pack",
            "50 Credits",
            14900,
            409,
            "PAYMENT_PRODUCT_TYPE_MISMATCH",
        ),
        (
            "one_time_for_subscription",
            {"is_recurring": False, "price": {"currency": "INR", "price": 79900, "discount": 0, "purchasing_power_parity": False, "type": "one_time_price"}},
            "subscription",
            "Pro",
            79900,
            409,
            "PAYMENT_PRODUCT_TYPE_MISMATCH",
        ),
        (
            "weekly_instead_of_monthly",
            {
                "is_recurring": True,
                "price": {
                    "currency": "INR",
                    "price": 79900,
                    "discount": 0,
                    "payment_frequency_count": 1,
                    "payment_frequency_interval": "Week",
                    "subscription_period_count": 12,
                    "subscription_period_interval": "Year",
                    "purchasing_power_parity": False,
                    "type": "recurring_price",
                },
            },
            "subscription",
            "Pro",
            79900,
            409,
            "PAYMENT_PRODUCT_INTERVAL_MISMATCH",
        ),
    ]

    for tag, spec, kind, item_name, expected_paise, expected_http, expected_code in scenarios:
        adapter = DodoPaymentAdapter(
            Settings(
                dodo_payments_environment="test_mode",
                dodo_payments_api_key="dodo_key_check",
                dodo_product_credits_50=f"pdt_50_{tag}",
                dodo_product_pro=f"pdt_pro_{tag}",
            )
        )

        from dodopayments import AsyncDodoPayments

        def _build_mock_sdk(mode, s=spec, a=adapter):
            def _h(req: real_httpx.Request) -> real_httpx.Response:
                pid = str(req.url).rsplit("/products/", 1)[-1].split("?")[0]
                return real_httpx.Response(
                    200,
                    json={
                        "brand_id": "b1",
                        "business_id": "bus1",
                        "created_at": "2026-06-01T00:00:00Z",
                        "credit_entitlements": [],
                        "entitlements": [],
                        "is_recurring": s["is_recurring"],
                        "license_key_enabled": False,
                        "metadata": {},
                        "price": s["price"],
                        "product_id": pid,
                        "tax_category": "saas",
                        "updated_at": "2026-06-01T00:00:00Z",
                    },
                )

            return AsyncDodoPayments(
                bearer_token=a.api_key,
                environment=mode,
                timeout=20.0,
                max_retries=0,
                http_client=real_httpx.AsyncClient(transport=real_httpx.MockTransport(_h)),
            )

        with patch.object(adapter, "_build_sdk_client", _build_mock_sdk):
            with pytest.raises(ApiServiceError) as exc_info:
                if kind == "credit_pack":
                    asyncio.run(
                        adapter.create_order(
                            user_id="u1",
                            user_email="u1@example.com",
                            customer_phone=None,
                            item_name=item_name,
                            amount_paise=expected_paise,
                            currency="INR",
                            receipt_id=f"r_{tag}",
                        )
                    )
                else:
                    asyncio.run(
                        adapter.create_subscription(
                            user_id="u1",
                            user_email="u1@example.com",
                            customer_phone=None,
                            plan_name=item_name,
                            amount_paise=expected_paise,
                            currency="INR",
                            receipt_id=f"r_{tag}",
                        )
                    )
        assert exc_info.value.status_code == expected_http, tag
        assert exc_info.value.code == expected_code, tag

    # 404 product from Dodo maps to 502 PAYMENT_PRODUCT_NOT_FOUND
    from dodopayments import AsyncDodoPayments

    adapter_404 = DodoPaymentAdapter(
        Settings(
            dodo_payments_environment="test_mode",
            dodo_payments_api_key="dodo_key_404",
            dodo_product_credits_50="pdt_missing_404",
        )
    )
    with patch.object(
        adapter_404,
        "_build_sdk_client",
        lambda mode: AsyncDodoPayments(
            bearer_token=adapter_404.api_key,
            environment=mode,
            timeout=20.0,
            max_retries=0,
            http_client=real_httpx.AsyncClient(
                transport=real_httpx.MockTransport(lambda req: real_httpx.Response(404, json={"detail": "Not found"}))
            ),
        ),
    ):
        with pytest.raises(ApiServiceError) as exc_404:
            asyncio.run(
                adapter_404.create_order(
                    user_id="u1",
                    user_email="u1@example.com",
                    customer_phone=None,
                    item_name="50 Credits",
                    amount_paise=14900,
                    currency="INR",
                    receipt_id="r_404",
                )
            )
    assert exc_404.value.status_code == 502
    assert exc_404.value.code == "PAYMENT_PRODUCT_NOT_FOUND"


def test_webhook_processing_cancelled_plan_changed_and_cancel_at_period_end(tmp_path):
    client = _make_client(tmp_path)
    uid = "user-dodo-events-1"
    headers = {"Authorization": f"Bearer {_make_jwt(uid, 'events@example.com')}"}

    # 1. Credit pack checkout -> payment.processing (no credits) -> payment.succeeded (50 credits) -> stale payment.processing (stays paid)
    pack_co = client.post(
        "/api/v1/billing/checkout",
        json={"kind": "credit_pack", "item_name": "50 Credits"},
        headers=headers,
    ).json()
    pack_ref = pack_co["order_id"]
    pack_sess = pack_co["checkout_session_id"]

    proc_body = json.dumps(
        {
            "type": "payment.processing",
            "event_id": "evt_pack_proc_1",
            "data": {
                "payment_id": "pay_proc_1",
                "checkout_session_id": pack_sess,
                "total_amount": 14900,
                "currency": "INR",
                "status": "processing",
                "metadata": {"checkout_ref": pack_ref, "user_id": uid},
            },
        }
    ).encode("utf-8")
    r_proc = client.post("/api/v1/webhooks/payments", content=proc_body, headers=_sign_dodo_webhook(proc_body))
    assert r_proc.status_code == 200
    assert r_proc.json()["result"]["status"] == "processed"
    proc_summary = client.get("/api/v1/billing/summary", headers=headers).json()
    assert proc_summary["wallet"]["purchased_balance"] == 0
    assert proc_summary["payments"][0]["status"] == "pending"

    paid_body = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_pack_paid_1",
            "data": {
                "payment_id": "pay_proc_1",
                "checkout_session_id": pack_sess,
                "total_amount": 14900,
                "currency": "INR",
                "status": "succeeded",
                "metadata": {"checkout_ref": pack_ref, "user_id": uid},
            },
        }
    ).encode("utf-8")
    r_paid = client.post("/api/v1/webhooks/payments", content=paid_body, headers=_sign_dodo_webhook(paid_body))
    assert r_paid.status_code == 200
    assert r_paid.json()["result"]["status"] == "processed"
    assert client.get("/api/v1/billing/summary", headers=headers).json()["wallet"]["purchased_balance"] == 50

    stale_proc = json.dumps(
        {
            "type": "payment.processing",
            "event_id": "evt_pack_proc_stale",
            "data": {
                "payment_id": "pay_proc_1",
                "checkout_session_id": pack_sess,
                "total_amount": 14900,
                "currency": "INR",
                "status": "processing",
                "metadata": {"checkout_ref": pack_ref, "user_id": uid},
            },
        }
    ).encode("utf-8")
    r_stale = client.post("/api/v1/webhooks/payments", content=stale_proc, headers=_sign_dodo_webhook(stale_proc))
    assert r_stale.status_code == 200
    assert r_stale.json()["result"]["status"] == "ignored_stale_failure"
    after_stale = client.get("/api/v1/billing/summary", headers=headers).json()
    assert after_stale["payments"][0]["status"] == "paid"
    assert after_stale["wallet"]["purchased_balance"] == 50

    # 2. payment.cancelled on a separate order marks failed with 0 extra credits
    cancel_co = client.post(
        "/api/v1/billing/checkout",
        json={"kind": "credit_pack", "item_name": "10 Credits"},
        headers=headers,
    ).json()
    canc_body = json.dumps(
        {
            "type": "payment.cancelled",
            "event_id": "evt_pack_cancelled_1",
            "data": {
                "payment_id": "pay_canc_1",
                "checkout_session_id": cancel_co["checkout_session_id"],
                "status": "cancelled",
                "metadata": {"checkout_ref": cancel_co["order_id"], "user_id": uid},
            },
        }
    ).encode("utf-8")
    r_canc = client.post("/api/v1/webhooks/payments", content=canc_body, headers=_sign_dodo_webhook(canc_body))
    assert r_canc.status_code == 200
    assert r_canc.json()["result"]["status"] == "processed"
    after_canc = client.get("/api/v1/billing/summary", headers=headers).json()
    assert after_canc["wallet"]["purchased_balance"] == 50
    assert any(p["status"] == "failed" for p in after_canc["payments"])

    # 3. Starter subscription -> subscription.plan_changed (Pro) -> subscription.updated (cancel_at_next_billing_date=True)
    starter_co = client.post(
        "/api/v1/billing/checkout",
        json={"kind": "subscription", "item_name": "Starter"},
        headers=headers,
    ).json()
    sub_id = starter_co["subscription_id"]
    act_body = json.dumps(
        {
            "type": "subscription.active",
            "event_id": "evt_sub_act_plan",
            "data": {
                "subscription_id": sub_id,
                "checkout_session_id": starter_co["checkout_session_id"],
                "product_id": "pdt_starter_test",
                "recurring_pre_tax_amount": 29900,
                "currency": "INR",
                "status": "active",
            },
        }
    ).encode("utf-8")
    client.post("/api/v1/webhooks/payments", content=act_body, headers=_sign_dodo_webhook(act_body))

    # Simulate subscription.plan_changed upgrade Starter -> Pro
    plan_chg_body = json.dumps(
        {
            "type": "subscription.plan_changed",
            "event_id": "evt_sub_plan_changed_pro",
            "data": {
                "subscription_id": sub_id,
                "product_id": "pdt_pro_test",
                "recurring_pre_tax_amount": 79900,
                "currency": "INR",
                "status": "active",
                "next_billing_date": "2026-08-01T00:00:00Z",
            },
        }
    ).encode("utf-8")
    r_chg = client.post("/api/v1/webhooks/payments", content=plan_chg_body, headers=_sign_dodo_webhook(plan_chg_body))
    assert r_chg.status_code == 200
    assert r_chg.json()["result"]["plan_name"] == "Pro"
    assert r_chg.json()["result"]["credited"] is True
    after_upgrade = client.get("/api/v1/billing/summary", headers=headers).json()
    assert after_upgrade["subscription"]["plan_name"] == "Pro"
    assert after_upgrade["wallet"]["subscription_balance"] == 500

    # Co-firing payment.succeeded using subscription_ids array must NOT double credit
    sub_arr_pay = json.dumps(
        {
            "type": "payment.succeeded",
            "event_id": "evt_sub_arr_pay_1",
            "data": {
                "payment_id": "pay_upgrade_1",
                "subscription_ids": [sub_id],
                "total_amount": 79900,
                "currency": "INR",
                "status": "succeeded",
            },
        }
    ).encode("utf-8")
    r_sub_pay = client.post("/api/v1/webhooks/payments", content=sub_arr_pay, headers=_sign_dodo_webhook(sub_arr_pay))
    assert r_sub_pay.status_code == 200
    assert r_sub_pay.json()["result"]["credited"] is False

    # subscription.updated with cancel_at_next_billing_date=True sets cancel_at_period_end without double crediting
    upd_body = json.dumps(
        {
            "type": "subscription.updated",
            "event_id": "evt_sub_upd_cancel_next",
            "data": {
                "subscription_id": sub_id,
                "product_id": "pdt_pro_test",
                "status": "active",
                "cancel_at_next_billing_date": True,
                "next_billing_date": "2026-08-01T00:00:00Z",
            },
        }
    ).encode("utf-8")
    r_upd = client.post("/api/v1/webhooks/payments", content=upd_body, headers=_sign_dodo_webhook(upd_body))
    assert r_upd.status_code == 200
    assert r_upd.json()["result"]["credited"] is False
    after_upd = client.get("/api/v1/billing/summary", headers=headers).json()
    assert after_upd["subscription"]["cancel_at_period_end"] is True
    assert after_upd["subscription"]["status"] == "active"


def test_sql_migration_0009_and_schema_hardening_integrity():
    root = Path(__file__).resolve().parents[2]
    mig_0009 = (root / "supabase" / "migrations" / "0009_dodo_payments_hardening.sql").read_text(encoding="utf-8")
    schema_sql = (root / "database" / "schema.sql").read_text(encoding="utf-8")

    # Migration 0009 defines hardened payment and subscription webhook RPCs with strict service_role permissions
    assert "create or replace function public.process_payment_event(" in mig_0009
    assert "create or replace function public.process_subscription_event(" in mig_0009
    assert "security definer" in mig_0009.lower()
    assert "revoke all on function public.process_payment_event" in mig_0009
    assert "grant execute on function public.process_subscription_event" in mig_0009
    assert "to service_role;" in mig_0009

    # Zero runtime cf_payment_id or cashfree provider branches in 0009 RPCs
    assert "cf_payment_id" not in mig_0009
    assert "'cashfree'" not in mig_0009
    assert "plan_changed" in mig_0009
    assert "'updated'" in mig_0009
    assert "cancel_at_next_billing_date" in mig_0009
    assert "idx_subscriptions_dodo_customer" in mig_0009

    # Historical compatibility column stays in schema snapshot alongside new Dodo columns & index
    assert "cf_subscription_id" in schema_sql
    assert "dodo_customer_id" in schema_sql
    assert "checkout_session_id" in schema_sql
    assert "idx_subscriptions_dodo_customer" in schema_sql

