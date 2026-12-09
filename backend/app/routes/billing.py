import json
import uuid
from typing import Any
from urllib.parse import parse_qs, urlencode
import httpx
from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse

from app.auth.jwt_auth import require_jwt_user
from app.config import Settings
from app.database import SupabaseOperationError, SupabaseServiceClient, map_billing_db_error
from app.models import (
    BillingSummaryResponse,
    CheckoutCreateRequest,
    CheckoutCreateResponse,
    CheckoutVerifyRequest,
    CheckoutVerifyResponse,
    SubscriptionCancelResponse,
)
from app.services.credits import PACK_CATALOG, PLAN_CATALOG, CreditPackSpec, PlanSpec
from app.services.payments import (
    OrderVerificationResult,
    PaymentProviderAdapter,
    SubscriptionVerificationResult,
    _plan_id_for_name,
    get_payment_adapter,
)
from app.utils.security import ApiServiceError, log_event

router = APIRouter(prefix="/v1", tags=["Billing & Credits"])

_PROVIDER_PLAN_ID_MAP: dict[str, PlanSpec] = {
    _plan_id_for_name(name): spec
    for name, spec in PLAN_CATALOG.items()
    if spec.monthly_price_paise > 0
}


def _extract_relation_name(rel: Any) -> str | None:
    if isinstance(rel, dict):
        name = rel.get("name")
        return str(name) if name else None
    if isinstance(rel, list) and rel and isinstance(rel[0], dict):
        name = rel[0].get("name")
        return str(name) if name else None
    return None


def _resolve_adapter(request: Request) -> PaymentProviderAdapter:
    adapter = getattr(request.app.state, "payment_adapter", None)
    if adapter is not None:
        return adapter
    return get_payment_adapter(request.app.state.settings)


def _require_billing_db(request: Request) -> SupabaseServiceClient | None:
    """
    Never allow silent in-memory billing fallback on Vercel serverless or non-dev/test runs.
    Missing Supabase configuration fails safely with HTTP 503.
    """
    settings = request.app.state.settings
    db = SupabaseServiceClient(settings)
    if db.configured:
        return db
    if not settings.is_vercel_runtime and settings.environment in {"test", "development"}:
        return None
    raise ApiServiceError(
        503,
        "BILLING_DATABASE_NOT_CONFIGURED",
        "Persistent billing database (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) is not configured on the backend.",
    )


def _resolve_plan_from_dodo(
    verification: SubscriptionVerificationResult,
    settings: Settings,
) -> PlanSpec | None:
    if verification.plan_id:
        mapped = settings.resolve_catalog_from_dodo_product_id(verification.plan_id)
        if mapped and mapped[0] == "subscription" and mapped[1] in PLAN_CATALOG:
            spec = PLAN_CATALOG[mapped[1]]
            if spec.monthly_price_paise > 0:
                return spec

        by_id = _PROVIDER_PLAN_ID_MAP.get(verification.plan_id.strip().lower())
        if by_id:
            return by_id

    tags = verification.subscription_tags or {}
    tag_plan = str(tags.get("plan_name") or tags.get("item_name") or "").strip()
    if tag_plan and tag_plan in PLAN_CATALOG and PLAN_CATALOG[tag_plan].monthly_price_paise > 0:
        return PLAN_CATALOG[tag_plan]

    if verification.amount_paise and verification.currency.upper() == "INR":
        matches = [
            spec
            for spec in PLAN_CATALOG.values()
            if spec.monthly_price_paise > 0 and spec.monthly_price_paise == verification.amount_paise
        ]
        if len(matches) == 1:
            return matches[0]
    return None


def _assert_dodo_subscription_ownership(
    *,
    verification: SubscriptionVerificationResult,
    user_id: str,
    user_email: str | None,
    has_local_owned_payment: bool = False,
) -> None:
    tags = verification.subscription_tags or {}
    tag_user_id = str(tags.get("user_id") or "").strip()
    if tag_user_id:
        if tag_user_id != user_id:
            raise ApiServiceError(
                403,
                "SUBSCRIPTION_OWNERSHIP_MISMATCH",
                "This Dodo Payments subscription is linked to a different user account.",
            )
        return

    if has_local_owned_payment:
        return

    dodo_email = (verification.customer_email or "").strip().lower()
    auth_email = (user_email or "").strip().lower()
    if dodo_email and auth_email and dodo_email == auth_email:
        return

    raise ApiServiceError(
        403,
        "SUBSCRIPTION_OWNERSHIP_UNVERIFIED",
        "Ownership of this Dodo Payments subscription could not be verified for your signed-in account.",
    )


async def _reconcile_subscription_record(
    *,
    db: SupabaseServiceClient | None,
    request: Request,
    adapter: PaymentProviderAdapter,
    user_id: str,
    user_email: str | None,
    sub_id: str,
    verification: SubscriptionVerificationResult,
    checkout_ref: str | None = None,
) -> str:
    settings: Settings = request.app.state.settings
    plan_spec = _resolve_plan_from_dodo(verification, settings)
    if not plan_spec:
        raise ApiServiceError(
            409,
            "UNRECOGNIZED_SUBSCRIPTION_PLAN",
            "Dodo subscription product does not match any active CleanData Studio plan.",
        )

    if verification.currency and verification.currency.upper() != "INR":
        raise ApiServiceError(
            409,
            "PAYMENT_CURRENCY_MISMATCH",
            "Dodo subscription currency did not match INR.",
        )

    if (
        verification.amount_paise is not None
        and verification.amount_paise > 0
        and verification.amount_paise != plan_spec.monthly_price_paise
    ):
        raise ApiServiceError(
            409,
            "PAYMENT_AMOUNT_MISMATCH",
            "Dodo subscription amount did not match our catalog plan price.",
        )

    provider_plan_id = verification.plan_id or settings.resolve_dodo_product_id("subscription", plan_spec.name) or _plan_id_for_name(plan_spec.name)
    payment_ref = checkout_ref or sub_id

    if db is not None:
        await db.ensure_user_billing_profile(user_id, user_email)
        row = await db.get_catalog_plan(plan_spec.name)
        if not row:
            raise ApiServiceError(
                503,
                "CATALOG_PLAN_MISSING",
                f"Plan '{plan_spec.name}' is not seeded in the database.",
            )
        plan_id = str(row["id"])
        existing_pay = await db.get_payment_for_user(user_id, payment_ref)
        if not existing_pay and verification.checkout_session_id:
            existing_pay = await db.get_payment_for_user(user_id, verification.checkout_session_id)
        if not existing_pay:
            await db.create_pending_payment(
                user_id=user_id,
                amount_paise=plan_spec.monthly_price_paise,
                currency="INR",
                provider=adapter.provider_name,
                provider_payment_id=payment_ref,
                provider_order_id=payment_ref,
                checkout_session_id=verification.checkout_session_id,
                kind="subscription",
                package_id=None,
                plan_id=plan_id,
            )
        await db.create_pending_subscription(
            user_id=user_id,
            plan_id=plan_id,
            provider=adapter.provider_name,
            provider_subscription_id=sub_id,
            provider_plan_id=provider_plan_id,
            checkout_session_id=verification.checkout_session_id,
            dodo_customer_id=verification.dodo_customer_id,
        )
    else:
        existing_pay = request.app.state.credits.get_payment_for_user(user_id, payment_ref)
        if not existing_pay and verification.checkout_session_id:
            existing_pay = request.app.state.credits.get_payment_for_user(
                user_id, verification.checkout_session_id
            )
        if not existing_pay:
            request.app.state.credits.create_pending_payment(
                user_id=user_id,
                amount_paise=plan_spec.monthly_price_paise,
                currency="INR",
                provider=adapter.provider_name,
                provider_payment_id=payment_ref,
                checkout_session_id=verification.checkout_session_id,
                kind="subscription",
                item_name=plan_spec.name,
            )
        request.app.state.credits.create_pending_subscription(
            user_id=user_id,
            plan_name=plan_spec.name,
            provider=adapter.provider_name,
            provider_subscription_id=sub_id,
            provider_plan_id=provider_plan_id,
            checkout_session_id=verification.checkout_session_id,
            dodo_customer_id=verification.dodo_customer_id,
        )

    return plan_spec.name


def _resolve_pack_from_dodo(
    verification: OrderVerificationResult,
    settings: Settings,
) -> CreditPackSpec | None:
    if verification.product_id:
        mapped = settings.resolve_catalog_from_dodo_product_id(verification.product_id)
        if mapped and mapped[0] == "credit_pack" and mapped[1] in PACK_CATALOG:
            return PACK_CATALOG[mapped[1]]

    tags = verification.order_tags or {}
    tag_item = str(tags.get("item_name") or "").strip()
    if tag_item and tag_item in PACK_CATALOG:
        return PACK_CATALOG[tag_item]

    if verification.amount_paise and verification.currency.upper() == "INR":
        matches = [
            spec
            for spec in PACK_CATALOG.values()
            if spec.price_paise == verification.amount_paise
        ]
        if len(matches) == 1:
            return matches[0]
    return None


def _order_belongs_to_user(
    *,
    verification: OrderVerificationResult,
    user_id: str,
    user_email: str | None,
) -> bool:
    tags = verification.order_tags or {}
    tag_user_id = str(tags.get("user_id") or "").strip()
    if tag_user_id:
        return tag_user_id == user_id

    dodo_email = (verification.customer_email or "").strip().lower()
    auth_email = (user_email or "").strip().lower()
    return bool(dodo_email and auth_email and dodo_email == auth_email)


async def _reconcile_order_record(
    *,
    db: SupabaseServiceClient | None,
    request: Request,
    adapter: PaymentProviderAdapter,
    user_id: str,
    user_email: str | None,
    order_id: str,
    verification: OrderVerificationResult,
) -> tuple[str, int, str]:
    settings: Settings = request.app.state.settings
    pack_spec = _resolve_pack_from_dodo(verification, settings)
    if not pack_spec:
        raise ApiServiceError(
            409,
            "UNRECOGNIZED_CREDIT_PACK",
            "Dodo payment product or metadata does not match any active CleanData Studio credit package.",
        )

    if verification.currency and verification.currency.upper() != "INR":
        raise ApiServiceError(
            409,
            "PAYMENT_CURRENCY_MISMATCH",
            "Dodo payment currency did not match INR.",
        )

    if verification.amount_paise > 0 and verification.amount_paise != pack_spec.price_paise:
        raise ApiServiceError(
            409,
            "PAYMENT_AMOUNT_MISMATCH",
            "Dodo payment amount did not match our catalog credit package price.",
        )

    if db is not None:
        await db.ensure_user_billing_profile(user_id, user_email)
        row = await db.get_catalog_package(pack_spec.name)
        if not row:
            raise ApiServiceError(
                503,
                "CATALOG_PACKAGE_MISSING",
                f"Credit package '{pack_spec.name}' is not seeded in the database.",
            )
        package_id = str(row["id"])
        await db.create_pending_payment(
            user_id=user_id,
            amount_paise=pack_spec.price_paise,
            currency="INR",
            provider=adapter.provider_name,
            provider_payment_id=order_id,
            provider_order_id=order_id,
            checkout_session_id=verification.checkout_session_id,
            kind="credit_pack",
            package_id=package_id,
            plan_id=None,
        )
    else:
        request.app.state.credits.create_pending_payment(
            user_id=user_id,
            amount_paise=pack_spec.price_paise,
            currency="INR",
            provider=adapter.provider_name,
            provider_payment_id=order_id,
            checkout_session_id=verification.checkout_session_id,
            kind="credit_pack",
            item_name=pack_spec.name,
        )

    return pack_spec.name, pack_spec.price_paise, pack_spec.currency


async def _cancel_superseded_paid_subscriptions(
    *,
    db: SupabaseServiceClient | None,
    request: Request,
    adapter: PaymentProviderAdapter,
    user_id: str,
    keep_subscription_id: str,
    request_id: str,
) -> None:
    if db is not None:
        others = await db.list_other_active_paid_subscriptions(user_id, keep_subscription_id)
    else:
        others = request.app.state.credits.list_other_active_subscriptions(
            user_id, keep_subscription_id
        )

    for old in others:
        old_id = old.get("provider_subscription_id")
        old_provider = str(old.get("provider") or "")
        if not old_id or old_provider not in {adapter.provider_name, "test_hmac"}:
            continue
        if adapter.provider_name == "dodo" and str(old_id).startswith("cd_sub_"):
            continue
        try:
            await adapter.cancel_subscription(str(old_id), request_id=request_id)
        except Exception:
            log_event(
                "dodo_old_subscription_cancel_warning",
                request_id,
                user_id=user_id,
                old_subscription_id=str(old_id),
            )


@router.get("/billing/summary", response_model=BillingSummaryResponse)
async def get_billing_summary(request: Request) -> BillingSummaryResponse:
    user = require_jwt_user(request)
    request_id = request.state.request_id
    db = _require_billing_db(request)
    if db is not None:
        try:
            return await db.get_billing_summary(user.user_id)
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/summary",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="get_billing_summary",
            ) from exc
    return request.app.state.credits.get_summary(user.user_id)


@router.post("/billing/checkout", response_model=CheckoutCreateResponse)
async def create_checkout(
    request: Request, payload: CheckoutCreateRequest
) -> CheckoutCreateResponse:
    user = require_jwt_user(request)
    request_id = request.state.request_id
    adapter = _resolve_adapter(request)
    db = _require_billing_db(request)

    package_id: str | None = None
    plan_id: str | None = None
    currency = "INR"
    receipt_id = uuid.uuid4().hex[:16]

    if payload.kind == "credit_pack":
        pack = PACK_CATALOG.get(payload.item_name)
        if not pack:
            raise ApiServiceError(
                422,
                "UNKNOWN_CREDIT_PACKAGE",
                f"Unknown credit package '{payload.item_name}'.",
            )
        amount_paise = pack.price_paise
        currency = pack.currency
        if db is not None:
            try:
                await db.ensure_user_billing_profile(user.user_id, user.email)
                row = await db.get_catalog_package(payload.item_name)
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/checkout",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="checkout_catalog_package_lookup",
                ) from exc
            if not row:
                raise ApiServiceError(
                    422,
                    "UNKNOWN_CREDIT_PACKAGE",
                    f"Credit package '{payload.item_name}' not found.",
                )
            package_id = str(row["id"])
            amount_paise = int(row["price"])
            currency = str(row["currency"])

        session = await adapter.create_order(
            user_id=user.user_id,
            user_email=user.email,
            customer_phone=payload.customer_phone,
            item_name=payload.item_name,
            amount_paise=amount_paise,
            currency=currency,
            receipt_id=receipt_id,
            request_id=request_id,
        )

        if db is not None:
            try:
                payment_id = await db.create_pending_payment(
                    user_id=user.user_id,
                    amount_paise=session.amount_paise,
                    currency=session.currency,
                    provider=session.provider,
                    provider_payment_id=session.order_id,
                    provider_order_id=session.order_id,
                    checkout_session_id=session.checkout_session_id,
                    kind="credit_pack",
                    package_id=package_id,
                    plan_id=None,
                )
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/checkout",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="create_pending_payment",
                ) from exc
        else:
            payment_id = request.app.state.credits.create_pending_payment(
                user_id=user.user_id,
                amount_paise=session.amount_paise,
                currency=session.currency,
                provider=session.provider,
                provider_payment_id=session.order_id,
                checkout_session_id=session.checkout_session_id,
                kind="credit_pack",
                item_name=payload.item_name,
            )

        log_event(
            "checkout_order_created",
            request_id,
            user_id=user.user_id,
            kind="credit_pack",
            item_name=payload.item_name,
            amount_paise=session.amount_paise,
            provider=session.provider,
            checkout_session_id=session.checkout_session_id,
        )

        return CheckoutCreateResponse(
            payment_id=payment_id,
            provider=session.provider,
            order_id=session.order_id,
            subscription_id=None,
            checkout_url=session.checkout_url,
            checkout_session_id=session.checkout_session_id,
            dodo_environment="live_mode" if session.dodo_environment == "live_mode" else "test_mode",
            amount_paise=session.amount_paise,
            currency=session.currency,
            kind="credit_pack",
            item_name=payload.item_name,
            message="Dodo Payments checkout session created. Complete payment via hosted checkout; credits activate only after verified server confirmation.",
        )

    # Recurring monthly subscription checkout (Free remains free without payment)
    plan = PLAN_CATALOG.get(payload.item_name)
    if not plan or plan.monthly_price_paise <= 0:
        raise ApiServiceError(
            422,
            "INVALID_SUBSCRIPTION_PLAN",
            f"Subscription plan '{payload.item_name}' cannot be purchased.",
        )
    amount_paise = plan.monthly_price_paise
    if db is not None:
        try:
            await db.ensure_user_billing_profile(user.user_id, user.email)
            row = await db.get_catalog_plan(payload.item_name)
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/checkout",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="checkout_catalog_plan_lookup",
            ) from exc
        if not row:
            raise ApiServiceError(
                422,
                "INVALID_SUBSCRIPTION_PLAN",
                f"Plan '{payload.item_name}' not found.",
            )
        plan_id = str(row["id"])
        amount_paise = int(row["monthly_price"])

    session = await adapter.create_subscription(
        user_id=user.user_id,
        user_email=user.email,
        customer_phone=payload.customer_phone,
        plan_name=payload.item_name,
        amount_paise=amount_paise,
        currency=currency,
        receipt_id=receipt_id,
        request_id=request_id,
    )
    checkout_ref = session.order_id

    if db is not None:
        try:
            payment_id = await db.create_pending_payment(
                user_id=user.user_id,
                amount_paise=session.amount_paise,
                currency=session.currency,
                provider=session.provider,
                provider_payment_id=checkout_ref,
                provider_order_id=checkout_ref,
                checkout_session_id=session.checkout_session_id,
                kind="subscription",
                package_id=None,
                plan_id=plan_id,
            )
            if session.subscription_id:
                await db.create_pending_subscription(
                    user_id=user.user_id,
                    plan_id=plan_id or "",
                    provider=session.provider,
                    provider_subscription_id=session.subscription_id,
                    provider_plan_id=session.provider_plan_id,
                    checkout_session_id=session.checkout_session_id,
                )
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/checkout",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="create_pending_subscription",
            ) from exc
    else:
        payment_id = request.app.state.credits.create_pending_payment(
            user_id=user.user_id,
            amount_paise=session.amount_paise,
            currency=session.currency,
            provider=session.provider,
            provider_payment_id=checkout_ref,
            checkout_session_id=session.checkout_session_id,
            kind="subscription",
            item_name=payload.item_name,
        )
        if session.subscription_id:
            request.app.state.credits.create_pending_subscription(
                user_id=user.user_id,
                plan_name=payload.item_name,
                provider=session.provider,
                provider_subscription_id=session.subscription_id,
                provider_plan_id=session.provider_plan_id,
                checkout_session_id=session.checkout_session_id,
            )

    log_event(
        "checkout_subscription_created",
        request_id,
        user_id=user.user_id,
        kind="subscription",
        item_name=payload.item_name,
        amount_paise=session.amount_paise,
        provider=session.provider,
        checkout_session_id=session.checkout_session_id,
    )

    return CheckoutCreateResponse(
        payment_id=payment_id,
        provider=session.provider,
        order_id=checkout_ref,
        subscription_id=session.subscription_id,
        checkout_url=session.checkout_url,
        checkout_session_id=session.checkout_session_id,
        dodo_environment="live_mode" if session.dodo_environment == "live_mode" else "test_mode",
        amount_paise=session.amount_paise,
        currency=session.currency,
        kind="subscription",
        item_name=payload.item_name,
        message="Dodo Payments subscription checkout session initialized. Complete payment via hosted checkout.",
    )


@router.post("/billing/verify", response_model=CheckoutVerifyResponse)
async def verify_checkout(
    request: Request, payload: CheckoutVerifyRequest
) -> CheckoutVerifyResponse:
    """
    Authoritative server-side verification invoked when returning from Dodo Payments checkout
    or when reconciling an existing Dodo subscription.
    Never trusts URL parameters alone — queries Dodo Payments directly and enforces user ownership,
    catalog product_id, amount, and currency integrity before persisting state or granting credits.
    """
    user = require_jwt_user(request)
    request_id = request.state.request_id
    adapter = _resolve_adapter(request)
    db = _require_billing_db(request)
    settings: Settings = request.app.state.settings

    if payload.kind == "credit_pack":
        order_ref = (payload.order_id or "").strip()
        sess_ref = (payload.session_id or "").strip()
        pay_ref = (payload.payment_id or "").strip()
        lookup_candidates = [c for c in (order_ref, sess_ref, pay_ref) if c]
        if not lookup_candidates:
            raise ApiServiceError(
                422,
                "MISSING_ORDER_ID",
                "order_id, session_id, or payment_id is required to verify a credit pack payment.",
            )
        primary_ref = order_ref or sess_ref or pay_ref

        owned: dict[str, Any] | None = None
        owner_any: str | None = None
        if db is not None:
            try:
                for cand in lookup_candidates:
                    owned = await db.get_payment_for_user(user.user_id, cand)
                    if owned:
                        owner_any = user.user_id
                        break
                if not owner_any:
                    for cand in lookup_candidates:
                        owner_any = await db.get_order_owner_any_user(cand)
                        if owner_any:
                            break
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="verify_get_payment",
                ) from exc
        else:
            for cand in lookup_candidates:
                owned = request.app.state.credits.get_payment_for_user(user.user_id, cand)
                if owned:
                    owner_any = user.user_id
                    break
            if not owner_any:
                for cand in lookup_candidates:
                    owner_any = request.app.state.credits.get_order_owner_any_user(cand)
                    if owner_any:
                        break

        if owner_any and owner_any != user.user_id:
            raise ApiServiceError(404, "ORDER_NOT_FOUND", "Payment order not found for your account.")

        resolved_sess_id = sess_ref or ((owned or {}).get("checkout_session_id") or "")
        resolved_dodo_pay_id = pay_ref or ((owned or {}).get("provider_reference_id") or "")

        verification = await adapter.fetch_order_status(
            primary_ref,
            session_id=resolved_sess_id or None,
            dodo_payment_id=resolved_dodo_pay_id or None,
            request_id=request_id,
        )

        if not owned:
            if not _order_belongs_to_user(
                verification=verification,
                user_id=user.user_id,
                user_email=user.email,
            ):
                raise ApiServiceError(
                    404, "ORDER_NOT_FOUND", "Payment order not found for your account."
                )
            reconcile_key = verification.order_id or primary_ref
            try:
                item_name, expected_paise, expected_currency = await _reconcile_order_record(
                    db=db,
                    request=request,
                    adapter=adapter,
                    user_id=user.user_id,
                    user_email=user.email,
                    order_id=reconcile_key,
                    verification=verification,
                )
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="reconcile_order_record",
                ) from exc
            owned_status = "pending"
            db_lookup_ref = reconcile_key
            log_event(
                "order_record_reconciled",
                request_id,
                user_id=user.user_id,
                order_id=reconcile_key,
                item_name=item_name,
            )
        else:
            if owned.get("kind") != "credit_pack":
                raise ApiServiceError(
                    404, "ORDER_NOT_FOUND", "Payment order not found for your account."
                )
            item_name = (
                owned.get("item_name")
                or _extract_relation_name(owned.get("credit_packages"))
                or None
            )
            expected_paise = int(owned["amount"] if db is not None else owned["amount_paise"])
            expected_currency = str(owned["currency"]).upper()
            owned_status = str(owned.get("status") or "pending")
            db_lookup_ref = str(owned.get("provider_payment_id") or primary_ref)

        if verification.order_status == "PAID":
            if verification.amount_paise != expected_paise or verification.currency != expected_currency:
                raise ApiServiceError(
                    409,
                    "PAYMENT_AMOUNT_MISMATCH",
                    "Dodo payment amount or currency did not match our catalog record.",
                )
            if verification.product_id:
                mapped_product = settings.resolve_catalog_from_dodo_product_id(verification.product_id)
                if mapped_product and (mapped_product[0] != "credit_pack" or (item_name and mapped_product[1] != item_name)):
                    raise ApiServiceError(
                        409,
                        "PAYMENT_PRODUCT_MISMATCH",
                        "Dodo product ID did not match the purchased credit package.",
                    )

            event_id = f"verify:order:{db_lookup_ref}:{verification.dodo_payment_id or 'paid'}"
            meta = {
                "event": "ORDER_VERIFY_PAID",
                "order_id": db_lookup_ref,
                "checkout_ref": db_lookup_ref,
                "checkout_session_id": verification.checkout_session_id or resolved_sess_id or None,
                "dodo_payment_id": verification.dodo_payment_id,
                "dodo_product_id": verification.product_id,
                "amount_paise": verification.amount_paise,
                "currency": verification.currency,
            }
            if db is not None:
                try:
                    rpc_result = await db.rpc(
                        "process_payment_event",
                        {
                            "p_provider": adapter.provider_name,
                            "p_event_id": event_id,
                            "p_provider_payment_id": db_lookup_ref,
                            "p_status": "paid",
                            "p_payload_meta": meta,
                        },
                    )
                except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                    raise map_billing_db_error(
                        exc,
                        endpoint="/api/v1/billing/verify",
                        request_id=request_id,
                        user_id=user.user_id,
                        default_operation="rpc_process_payment_event",
                    ) from exc
            else:
                rpc_result = request.app.state.credits.process_payment_event(
                    provider=adapter.provider_name,
                    event_id=event_id,
                    provider_payment_id=db_lookup_ref,
                    status="paid",
                    payload_meta=meta,
                )

            rpc_status = rpc_result.get("status") if isinstance(rpc_result, dict) else None
            if rpc_status in {"amount_mismatch", "currency_mismatch"}:
                raise ApiServiceError(
                    409,
                    "PAYMENT_AMOUNT_MISMATCH",
                    "Dodo payment amount or currency did not match our catalog record.",
                )
            if rpc_status == "payment_not_found":
                raise ApiServiceError(
                    503,
                    "BILLING_RECONCILIATION_FAILED",
                    "Unable to reconcile verified Dodo payment with database.",
                )

            if db is not None:
                try:
                    summary = await db.get_billing_summary(user.user_id)
                except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                    raise map_billing_db_error(
                        exc,
                        endpoint="/api/v1/billing/verify",
                        request_id=request_id,
                        user_id=user.user_id,
                        default_operation="get_billing_summary",
                    ) from exc
            else:
                summary = request.app.state.credits.get_summary(user.user_id)
            log_event(
                "billing_order_verified",
                request_id,
                user_id=user.user_id,
                order_id=db_lookup_ref,
                rpc_status=rpc_status,
            )

            return CheckoutVerifyResponse(
                kind="credit_pack",
                status="paid",
                item_name=item_name,
                wallet=summary.wallet,
                subscription=summary.subscription,
                message="Payment verified with Dodo Payments and purchased credits added to your wallet.",
            )

        if verification.order_status == "EXPIRED":
            event_id = f"verify:order:{db_lookup_ref}:expired"
            meta = {
                "event": "ORDER_VERIFY_EXPIRED",
                "checkout_ref": db_lookup_ref,
                "checkout_session_id": verification.checkout_session_id or resolved_sess_id or None,
            }
            if db is not None:
                try:
                    await db.rpc(
                        "process_payment_event",
                        {
                            "p_provider": adapter.provider_name,
                            "p_event_id": event_id,
                            "p_provider_payment_id": db_lookup_ref,
                            "p_status": "failed",
                            "p_payload_meta": meta,
                        },
                    )
                    summary = await db.get_billing_summary(user.user_id)
                except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                    raise map_billing_db_error(
                        exc,
                        endpoint="/api/v1/billing/verify",
                        request_id=request_id,
                        user_id=user.user_id,
                        default_operation="rpc_process_payment_event",
                    ) from exc
            else:
                request.app.state.credits.process_payment_event(
                    provider=adapter.provider_name,
                    event_id=event_id,
                    provider_payment_id=db_lookup_ref,
                    status="failed",
                    payload_meta=meta,
                )
                summary = request.app.state.credits.get_summary(user.user_id)

            return CheckoutVerifyResponse(
                kind="credit_pack",
                status="failed",
                item_name=item_name,
                wallet=summary.wallet,
                subscription=summary.subscription,
                message="Payment expired or failed before completion.",
            )

        if db is not None:
            try:
                summary = await db.get_billing_summary(user.user_id)
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="get_billing_summary",
                ) from exc
        else:
            summary = request.app.state.credits.get_summary(user.user_id)
        return CheckoutVerifyResponse(
            kind="credit_pack",
            status="paid" if owned_status == "paid" else "pending",
            item_name=item_name,
            wallet=summary.wallet,
            subscription=summary.subscription,
            message=(
                "Payment confirmed."
                if owned_status == "paid"
                else "Payment is still pending confirmation from Dodo Payments. Credits will activate once settled."
            ),
        )

    # Subscription verification & secure missing-record reconciliation
    sub_ref = (payload.subscription_id or "").strip()
    order_ref = (payload.order_id or "").strip()
    sess_ref = (payload.session_id or "").strip()
    pay_ref = (payload.payment_id or "").strip()
    sub_candidates = [c for c in (sub_ref, order_ref, sess_ref, pay_ref) if c]

    if not sub_candidates:
        raise ApiServiceError(
            422,
            "MISSING_SUBSCRIPTION_ID",
            "subscription_id, order_id, session_id, or payment_id is required to verify a subscription checkout.",
        )

    owned_sub: dict[str, Any] | None = None
    owned_pay: dict[str, Any] | None = None
    owner_any: str | None = None

    if db is not None:
        try:
            for cand in sub_candidates:
                owned_sub = await db.get_subscription_for_user(user.user_id, cand)
                if owned_sub:
                    owner_any = user.user_id
                    break
            for cand in sub_candidates:
                owned_pay = await db.get_payment_for_user(user.user_id, cand)
                if owned_pay:
                    owner_any = user.user_id
                    break
            if not owner_any:
                for cand in sub_candidates:
                    owner_any = await db.get_subscription_owner_any_user(cand)
                    if owner_any:
                        break
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/verify",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="verify_get_subscription",
            ) from exc
        item_name = (
            _extract_relation_name((owned_sub or {}).get("plans"))
            or _extract_relation_name((owned_pay or {}).get("plans"))
        )
    else:
        for cand in sub_candidates:
            owned_sub = request.app.state.credits.get_subscription_for_user(user.user_id, cand)
            if owned_sub:
                owner_any = user.user_id
                break
        for cand in sub_candidates:
            owned_pay = request.app.state.credits.get_payment_for_user(user.user_id, cand)
            if owned_pay:
                owner_any = user.user_id
                break
        if not owner_any:
            for cand in sub_candidates:
                owner_any = request.app.state.credits.get_subscription_owner_any_user(cand)
                if owner_any:
                    break
        item_name = (owned_sub or {}).get("plan_name") or (owned_pay or {}).get("item_name")

    if owner_any and owner_any != user.user_id:
        raise ApiServiceError(
            403,
            "SUBSCRIPTION_OWNERSHIP_MISMATCH",
            "This subscription belongs to a different CleanData Studio account.",
        )

    resolved_sess_id = (
        sess_ref
        or (owned_sub or {}).get("checkout_session_id")
        or (owned_pay or {}).get("checkout_session_id")
        or ""
    )
    resolved_dodo_pay_id = pay_ref or (owned_pay or {}).get("provider_reference_id") or ""
    primary_sub_lookup = (
        sub_ref
        or (owned_sub or {}).get("provider_subscription_id")
        or resolved_sess_id
        or order_ref
        or pay_ref
    )

    verification = await adapter.fetch_subscription_status(
        primary_sub_lookup,
        session_id=resolved_sess_id or None,
        dodo_payment_id=resolved_dodo_pay_id or None,
        request_id=request_id,
    )
    resolved_sub_id = verification.subscription_id
    checkout_ref = (
        order_ref
        or str((verification.subscription_tags or {}).get("checkout_ref") or "").strip()
        or ((owned_pay or {}).get("provider_payment_id"))
        or None
    )

    if not owned_sub:
        _assert_dodo_subscription_ownership(
            verification=verification,
            user_id=user.user_id,
            user_email=user.email,
            has_local_owned_payment=bool(owned_pay),
        )
        if resolved_sub_id.startswith("sub_") or verification.subscription_status == "ACTIVE":
            try:
                item_name = await _reconcile_subscription_record(
                    db=db,
                    request=request,
                    adapter=adapter,
                    user_id=user.user_id,
                    user_email=user.email,
                    sub_id=resolved_sub_id,
                    verification=verification,
                    checkout_ref=checkout_ref,
                )
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="reconcile_subscription_record",
                ) from exc
            log_event(
                "subscription_record_reconciled",
                request_id,
                user_id=user.user_id,
                subscription_id=resolved_sub_id,
                plan_name=item_name,
            )

    dodo_status = verification.subscription_status.upper()

    if dodo_status == "ACTIVE":
        expected_plan = PLAN_CATALOG.get(item_name or "") or _resolve_plan_from_dodo(verification, settings)
        if expected_plan:
            if verification.currency and verification.currency.upper() != "INR":
                raise ApiServiceError(
                    409,
                    "PAYMENT_CURRENCY_MISMATCH",
                    "Dodo subscription currency did not match INR.",
                )
            if (
                verification.amount_paise is not None
                and verification.amount_paise > 0
                and verification.amount_paise != expected_plan.monthly_price_paise
            ):
                raise ApiServiceError(
                    409,
                    "PAYMENT_AMOUNT_MISMATCH",
                    "Dodo subscription amount did not match our catalog plan price.",
                )
            if verification.plan_id:
                mapped_plan = settings.resolve_catalog_from_dodo_product_id(verification.plan_id)
                if mapped_plan and (mapped_plan[0] != "subscription" or mapped_plan[1] != expected_plan.name):
                    raise ApiServiceError(
                        409,
                        "PAYMENT_PRODUCT_MISMATCH",
                        "Dodo product ID did not match the selected subscription plan.",
                    )

        if owned_sub and str(owned_sub.get("status") or "").lower() == "active":
            if db is not None:
                try:
                    summary = await db.get_billing_summary(user.user_id)
                except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                    raise map_billing_db_error(
                        exc,
                        endpoint="/api/v1/billing/verify",
                        request_id=request_id,
                        user_id=user.user_id,
                        default_operation="get_billing_summary",
                    ) from exc
            else:
                summary = request.app.state.credits.get_summary(user.user_id)
            log_event(
                "billing_subscription_already_active",
                request_id,
                user_id=user.user_id,
                subscription_id=resolved_sub_id,
            )
            return CheckoutVerifyResponse(
                kind="subscription",
                status="active",
                item_name=item_name or (expected_plan.name if expected_plan else None),
                wallet=summary.wallet,
                subscription=summary.subscription,
                message=f"{item_name or 'Monthly'} subscription is active and monthly credits are ready.",
            )

        # Cancel any prior active paid subscription before finalizing activation
        try:
            await _cancel_superseded_paid_subscriptions(
                db=db,
                request=request,
                adapter=adapter,
                user_id=user.user_id,
                keep_subscription_id=resolved_sub_id,
                request_id=request_id,
            )
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/verify",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="list_other_subscriptions",
            ) from exc

        event_id = f"verify:sub:{resolved_sub_id}:active"
        sub_meta = {
            "event": "SUBSCRIPTION_VERIFY_ACTIVE",
            "provider_plan_id": verification.plan_id,
            "dodo_product_id": verification.plan_id,
            "dodo_customer_id": verification.dodo_customer_id,
            "checkout_session_id": verification.checkout_session_id or resolved_sess_id or None,
            "checkout_ref": checkout_ref,
        }
        if db is not None:
            try:
                rpc_result = await db.rpc(
                    "process_subscription_event",
                    {
                        "p_provider": adapter.provider_name,
                        "p_event_id": event_id,
                        "p_subscription_id": resolved_sub_id,
                        "p_event_kind": "activated",
                        "p_provider_payment_id": verification.dodo_payment_id,
                        "p_amount_paise": verification.amount_paise,
                        "p_currency": verification.currency,
                        "p_period_end": verification.next_schedule_date,
                        "p_payload_meta": sub_meta,
                    },
                )
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="rpc_process_subscription_event",
                ) from exc
        else:
            rpc_result = request.app.state.credits.process_subscription_event(
                provider=adapter.provider_name,
                event_id=event_id,
                subscription_id=resolved_sub_id,
                event_kind="activated",
                provider_payment_id=verification.dodo_payment_id,
                amount_paise=verification.amount_paise,
                currency=verification.currency,
                payload_meta=sub_meta,
            )

        rpc_status = rpc_result.get("status") if isinstance(rpc_result, dict) else None
        if rpc_status in {"amount_mismatch", "currency_mismatch"}:
            raise ApiServiceError(
                409,
                "PAYMENT_AMOUNT_MISMATCH",
                "Dodo subscription amount or currency did not match our catalog record.",
            )
        if rpc_status in {"subscription_not_found", "plan_not_found"}:
            raise ApiServiceError(
                503,
                "BILLING_RECONCILIATION_FAILED",
                "Unable to reconcile verified Dodo subscription with database.",
            )

        if db is not None:
            try:
                summary = await db.get_billing_summary(user.user_id)
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="get_billing_summary",
                ) from exc
        else:
            summary = request.app.state.credits.get_summary(user.user_id)
        log_event(
            "billing_subscription_verified",
            request_id,
            user_id=user.user_id,
            subscription_id=resolved_sub_id,
            rpc_status=rpc_status,
            credited=rpc_result.get("credited") if isinstance(rpc_result, dict) else None,
        )

        resolved_plan_display = item_name or (expected_plan.name if expected_plan else "Monthly")
        return CheckoutVerifyResponse(
            kind="subscription",
            status="active",
            item_name=resolved_plan_display,
            wallet=summary.wallet,
            subscription=summary.subscription,
            message=f"{resolved_plan_display} subscription is active and monthly credits are ready.",
        )

    if dodo_status in {"CANCELLED", "CUSTOMER_CANCELLED", "PAUSED"}:
        mapped_status = "canceled"
        event_kind = "canceled"
        msg = "Subscription checkout was cancelled."
    elif dodo_status in {"EXPIRED", "COMPLETED"}:
        mapped_status = "expired"
        event_kind = "expired"
        msg = "Subscription has expired."
    elif dodo_status in {"BANK_APPROVAL_FAILED", "ON_HOLD"}:
        mapped_status = "failed"
        event_kind = "payment_failed"
        msg = "Subscription payment or mandate authorization failed."
    else:
        mapped_status = "pending"
        event_kind = None
        msg = "Subscription payment is still pending confirmation from Dodo Payments."

    if event_kind and (owned_sub or owned_pay):
        event_id = f"verify:sub:{resolved_sub_id}:{event_kind}"
        fail_meta = {
            "event": f"SUBSCRIPTION_VERIFY_{dodo_status}",
            "checkout_ref": checkout_ref,
            "checkout_session_id": verification.checkout_session_id or resolved_sess_id or None,
        }
        if db is not None:
            try:
                await db.rpc(
                    "process_subscription_event",
                    {
                        "p_provider": adapter.provider_name,
                        "p_event_id": event_id,
                        "p_subscription_id": resolved_sub_id,
                        "p_event_kind": event_kind,
                        "p_payload_meta": fail_meta,
                    },
                )
            except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                raise map_billing_db_error(
                    exc,
                    endpoint="/api/v1/billing/verify",
                    request_id=request_id,
                    user_id=user.user_id,
                    default_operation="rpc_process_subscription_event",
                ) from exc
        else:
            request.app.state.credits.process_subscription_event(
                provider=adapter.provider_name,
                event_id=event_id,
                subscription_id=resolved_sub_id,
                event_kind=event_kind,
                payload_meta=fail_meta,
            )

    if db is not None:
        try:
            summary = await db.get_billing_summary(user.user_id)
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/verify",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="get_billing_summary",
            ) from exc
    else:
        summary = request.app.state.credits.get_summary(user.user_id)
    return CheckoutVerifyResponse(
        kind="subscription",
        status=mapped_status,
        item_name=item_name,
        wallet=summary.wallet,
        subscription=summary.subscription,
        message=msg,
    )


@router.post("/billing/subscription/cancel", response_model=SubscriptionCancelResponse)
async def cancel_active_subscription(request: Request) -> SubscriptionCancelResponse:
    user = require_jwt_user(request)
    request_id = request.state.request_id
    adapter = _resolve_adapter(request)
    db = _require_billing_db(request)

    sub_provider = adapter.provider_name
    if db is not None:
        try:
            active_sub = await db.get_latest_active_paid_subscription(user.user_id)
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/subscription/cancel",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="select_latest_active_subscription",
            ) from exc
        if not active_sub or not active_sub.get("provider_subscription_id"):
            raise ApiServiceError(
                404,
                "NO_ACTIVE_SUBSCRIPTION",
                "No active paid subscription found on your account.",
            )
        sub_id = str(active_sub["provider_subscription_id"])
        sub_provider = str(active_sub.get("provider") or adapter.provider_name)
        plan_name = _extract_relation_name(active_sub.get("plans")) or "Free"
    else:
        summary = request.app.state.credits.get_summary(user.user_id)
        sub_id = summary.subscription.provider_subscription_id or ""
        sub_provider = summary.subscription.provider
        plan_name = summary.subscription.plan_name
        if not sub_id or summary.subscription.status not in {"active", "past_due"}:
            raise ApiServiceError(
                404,
                "NO_ACTIVE_SUBSCRIPTION",
                "No active paid subscription found on your account.",
            )

    if sub_provider in {adapter.provider_name, "test_hmac"} and not (
        adapter.provider_name == "dodo" and sub_id.startswith("cd_sub_")
    ):
        await adapter.cancel_subscription(sub_id, request_id=request_id)

    event_id = f"user_cancel:{sub_id}:{uuid.uuid4().hex[:8]}"

    if db is not None:
        try:
            await db.rpc(
                "process_subscription_event",
                {
                    "p_provider": sub_provider,
                    "p_event_id": event_id,
                    "p_subscription_id": sub_id,
                    "p_event_kind": "canceled",
                    "p_payload_meta": {"event": "USER_INITIATED_CANCEL"},
                },
            )
        except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
            raise map_billing_db_error(
                exc,
                endpoint="/api/v1/billing/subscription/cancel",
                request_id=request_id,
                user_id=user.user_id,
                default_operation="rpc_process_subscription_event",
            ) from exc
    else:
        request.app.state.credits.process_subscription_event(
            provider=sub_provider,
            event_id=event_id,
            subscription_id=sub_id,
            event_kind="canceled",
        )

    log_event(
        "subscription_canceled",
        request_id,
        user_id=user.user_id,
        subscription_id=sub_id,
        plan_name=plan_name,
    )

    return SubscriptionCancelResponse(
        subscription_id=sub_id,
        status="canceled",
        plan_name=plan_name,
        message=f"Your {plan_name} subscription has been cancelled on Dodo Payments and will not renew.",
    )


def _clean_redirect_param(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text or (text.startswith("{") and text.endswith("}")):
        return None
    return text


@router.get("/billing/return")
async def handle_payment_return_get(request: Request) -> RedirectResponse:
    """Redirect Dodo Payments GET return query parameters to /dashboard/billing."""
    return await _build_billing_return_redirect(request)


@router.post("/billing/return", include_in_schema=False)
async def handle_payment_return_post(request: Request) -> RedirectResponse:
    """Redirect Dodo Payments POST return parameters to /dashboard/billing."""
    return await _build_billing_return_redirect(request)


async def _build_billing_return_redirect(request: Request) -> RedirectResponse:
    """
    Compatibility redirect endpoint that forwards Dodo Payments return query/form
    parameters cleanly to the Vite SPA /dashboard/billing page where authenticated verify runs.
    """
    settings = request.app.state.settings
    qp = request.query_params
    body_params: dict[str, Any] = {}

    if request.method == "POST":
        raw_body = await request.body()
        content_type = (request.headers.get("content-type") or "").lower()
        if "application/json" in content_type and raw_body:
            try:
                parsed_json = json.loads(raw_body.decode("utf-8"))
                if isinstance(parsed_json, dict):
                    body_params = parsed_json
            except Exception:
                body_params = {}
        elif raw_body:
            try:
                parsed_qs = parse_qs(raw_body.decode("utf-8"), keep_blank_values=False)
                body_params = {k: v[0] for k, v in parsed_qs.items() if v}
            except Exception:
                body_params = {}

    checkout_ref = _clean_redirect_param(
        qp.get("checkout_ref")
        or qp.get("order_id")
        or body_params.get("checkout_ref")
        or body_params.get("order_id")
    )
    session_id = _clean_redirect_param(
        qp.get("session_id")
        or body_params.get("session_id")
    )
    payment_id = _clean_redirect_param(
        qp.get("payment_id")
        or body_params.get("payment_id")
    )
    subscription_id = _clean_redirect_param(
        qp.get("subscription_id")
        or body_params.get("subscription_id")
    )
    status = _clean_redirect_param(
        qp.get("status")
        or body_params.get("status")
    )
    kind = _clean_redirect_param(qp.get("kind") or body_params.get("kind"))
    if not kind:
        kind = "subscription" if subscription_id else ("credit_pack" if (checkout_ref or payment_id) else None)

    out_params: dict[str, str] = {}
    if kind:
        out_params["kind"] = kind
    if checkout_ref:
        out_params["checkout_ref"] = checkout_ref
    if session_id:
        out_params["session_id"] = session_id
    if payment_id:
        out_params["payment_id"] = payment_id
    if subscription_id:
        out_params["subscription_id"] = subscription_id
    if status:
        out_params["status"] = status

    frontend_base = settings.resolved_frontend_origin.rstrip("/")
    query_str = f"?{urlencode(out_params)}" if out_params else ""
    return RedirectResponse(url=f"{frontend_base}/dashboard/billing{query_str}", status_code=303)


@router.post("/webhooks/payments")
async def handle_payment_webhook(request: Request) -> dict:
    request_id = request.state.request_id
    adapter = _resolve_adapter(request)
    db = _require_billing_db(request)
    settings: Settings = request.app.state.settings
    if adapter.provider_name == "dodo":
        settings.validate_dodo_configuration(
            require_api_key=False,
            require_webhook_key=True,
            check_products=True,
        )

    raw_body = await request.body()
    webhook_id = request.headers.get("webhook-id") or ""
    signature = request.headers.get("webhook-signature") or ""
    timestamp = request.headers.get("webhook-timestamp") or ""

    if not adapter.verify_webhook_signature(raw_body, signature, timestamp, webhook_id):
        log_event(
            "webhook_signature_rejected",
            request_id,
            provider=adapter.provider_name,
            has_webhook_id=bool(webhook_id),
            has_signature=bool(signature),
            has_timestamp=bool(timestamp),
            dodo_environment=settings.resolved_dodo_environment,
            webhook_secret_source=settings.webhook_secret_source,
        )
        raise ApiServiceError(
            401,
            "INVALID_WEBHOOK_SIGNATURE",
            "Dodo webhook signature verification failed.",
        )

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception as exc:
        raise ApiServiceError(
            400, "INVALID_WEBHOOK_PAYLOAD", "Malformed JSON webhook body."
        ) from exc

    parsed = adapter.parse_webhook_event(payload, event_id_fallback=webhook_id or None)
    webhook_meta = dict(parsed.payload_meta)
    if parsed.dodo_product_id:
        mapped_product = settings.resolve_catalog_from_dodo_product_id(parsed.dodo_product_id)
        if mapped_product and mapped_product[0] == "subscription":
            webhook_meta["resolved_plan_name"] = mapped_product[1]

    if parsed.domain == "subscription":
        if not parsed.subscription_id:
            result: dict = {"status": "ignored", "reason": "missing_subscription_id"}
        else:
            if db is not None:
                try:
                    result = await db.rpc(
                        "process_subscription_event",
                        {
                            "p_provider": adapter.provider_name,
                            "p_event_id": parsed.event_id,
                            "p_subscription_id": parsed.subscription_id,
                            "p_event_kind": parsed.status,
                            "p_provider_payment_id": parsed.dodo_payment_id,
                            "p_amount_paise": parsed.amount_paise,
                            "p_currency": parsed.currency,
                            "p_period_end": parsed.next_schedule_date,
                            "p_payload_meta": webhook_meta,
                        },
                    )
                except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                    raise map_billing_db_error(
                        exc,
                        endpoint="/api/v1/webhooks/payments",
                        request_id=request_id,
                        default_operation="rpc_process_subscription_event",
                    ) from exc
            else:
                result = request.app.state.credits.process_subscription_event(
                    provider=adapter.provider_name,
                    event_id=parsed.event_id,
                    subscription_id=parsed.subscription_id,
                    event_kind=parsed.status,
                    provider_payment_id=parsed.dodo_payment_id,
                    amount_paise=parsed.amount_paise,
                    currency=parsed.currency,
                    payload_meta=webhook_meta,
                )

            # Secure webhook reconciliation if pending DB records were missing
            if isinstance(result, dict) and result.get("status") == "subscription_not_found":
                try:
                    dodo_sub = await adapter.fetch_subscription_status(
                        parsed.subscription_id,
                        session_id=parsed.checkout_session_id,
                        dodo_payment_id=parsed.dodo_payment_id,
                        request_id=request_id,
                    )
                    tags = dodo_sub.subscription_tags or {}
                    resolved_uid = (
                        str(tags.get("user_id") or webhook_meta.get("tag_user_id") or "").strip()
                        or None
                    )
                    resolved_email = dodo_sub.customer_email or parsed.customer_email
                    if not resolved_uid and db is not None and resolved_email:
                        resolved_uid = await db.find_user_id_by_email(resolved_email)

                    if resolved_uid:
                        await _reconcile_subscription_record(
                            db=db,
                            request=request,
                            adapter=adapter,
                            user_id=resolved_uid,
                            user_email=resolved_email,
                            sub_id=parsed.subscription_id,
                            verification=dodo_sub,
                            checkout_ref=parsed.checkout_ref,
                        )
                        if db is not None:
                            result = await db.rpc(
                                "process_subscription_event",
                                {
                                    "p_provider": adapter.provider_name,
                                    "p_event_id": parsed.event_id,
                                    "p_subscription_id": parsed.subscription_id,
                                    "p_event_kind": parsed.status,
                                    "p_provider_payment_id": parsed.dodo_payment_id or dodo_sub.dodo_payment_id,
                                    "p_amount_paise": parsed.amount_paise or dodo_sub.amount_paise,
                                    "p_currency": parsed.currency,
                                    "p_period_end": parsed.next_schedule_date or dodo_sub.next_schedule_date,
                                    "p_payload_meta": webhook_meta,
                                },
                            )
                        else:
                            result = request.app.state.credits.process_subscription_event(
                                provider=adapter.provider_name,
                                event_id=parsed.event_id,
                                subscription_id=parsed.subscription_id,
                                event_kind=parsed.status,
                                provider_payment_id=parsed.dodo_payment_id or dodo_sub.dodo_payment_id,
                                amount_paise=parsed.amount_paise or dodo_sub.amount_paise,
                                currency=parsed.currency,
                                payload_meta=webhook_meta,
                            )
                except ApiServiceError:
                    log_event(
                        "webhook_subscription_reconcile_rejected",
                        request_id,
                        subscription_id=parsed.subscription_id,
                    )
                except Exception:
                    log_event(
                        "webhook_subscription_reconcile_error",
                        request_id,
                        subscription_id=parsed.subscription_id,
                    )

            if isinstance(result, dict):
                for old_sub_id in result.get("superseded_subscription_ids") or []:
                    if adapter.provider_name == "dodo" and str(old_sub_id).startswith("cd_sub_"):
                        continue
                    try:
                        await adapter.cancel_subscription(str(old_sub_id), request_id=request_id)
                    except Exception:
                        log_event(
                            "dodo_old_subscription_cancel_warning",
                            request_id,
                            old_subscription_id=str(old_sub_id),
                        )
    elif parsed.domain == "order":
        if not parsed.provider_payment_id:
            result = {"status": "ignored", "reason": "missing_payment_id"}
        else:
            if db is not None:
                try:
                    result = await db.rpc(
                        "process_payment_event",
                        {
                            "p_provider": adapter.provider_name,
                            "p_event_id": parsed.event_id,
                            "p_provider_payment_id": parsed.provider_payment_id,
                            "p_status": parsed.status,
                            "p_payload_meta": parsed.payload_meta,
                        },
                    )
                except (SupabaseOperationError, httpx.HTTPError, ValueError, TypeError) as exc:
                    raise map_billing_db_error(
                        exc,
                        endpoint="/api/v1/webhooks/payments",
                        request_id=request_id,
                        default_operation="rpc_process_payment_event",
                    ) from exc
            else:
                result = request.app.state.credits.process_payment_event(
                    provider=adapter.provider_name,
                    event_id=parsed.event_id,
                    provider_payment_id=parsed.provider_payment_id,
                    status=parsed.status,
                    payload_meta=parsed.payload_meta,
                )

            # Secure order webhook reconciliation if pending DB payment record was missing
            if isinstance(result, dict) and result.get("status") == "payment_not_found" and parsed.status != "refunded":
                try:
                    dodo_order = await adapter.fetch_order_status(
                        parsed.provider_payment_id,
                        session_id=parsed.checkout_session_id,
                        dodo_payment_id=parsed.dodo_payment_id,
                        request_id=request_id,
                    )
                    tags = dodo_order.order_tags or {}
                    resolved_uid = (
                        str(tags.get("user_id") or parsed.payload_meta.get("tag_user_id") or "").strip()
                        or None
                    )
                    resolved_email = dodo_order.customer_email or parsed.customer_email
                    if not resolved_uid and db is not None and resolved_email:
                        resolved_uid = await db.find_user_id_by_email(resolved_email)

                    if resolved_uid:
                        reconcile_key = parsed.checkout_ref or dodo_order.order_id or parsed.provider_payment_id
                        await _reconcile_order_record(
                            db=db,
                            request=request,
                            adapter=adapter,
                            user_id=resolved_uid,
                            user_email=resolved_email,
                            order_id=reconcile_key,
                            verification=dodo_order,
                        )
                        if db is not None:
                            result = await db.rpc(
                                "process_payment_event",
                                {
                                    "p_provider": adapter.provider_name,
                                    "p_event_id": parsed.event_id,
                                    "p_provider_payment_id": reconcile_key,
                                    "p_status": parsed.status,
                                    "p_payload_meta": parsed.payload_meta,
                                },
                            )
                        else:
                            result = request.app.state.credits.process_payment_event(
                                provider=adapter.provider_name,
                                event_id=parsed.event_id,
                                provider_payment_id=reconcile_key,
                                status=parsed.status,
                                payload_meta=parsed.payload_meta,
                            )
                except ApiServiceError:
                    log_event(
                        "webhook_order_reconcile_rejected",
                        request_id,
                        order_id=parsed.provider_payment_id,
                    )
                except Exception:
                    log_event(
                        "webhook_order_reconcile_error",
                        request_id,
                        order_id=parsed.provider_payment_id,
                    )
    else:
        result = {"status": "ignored", "event": parsed.event_type}

    log_event(
        "payment_webhook_processed",
        request_id,
        provider=adapter.provider_name,
        domain=parsed.domain,
        event_id=parsed.event_id,
        status=parsed.status,
        outcome=result.get("status") if isinstance(result, dict) else "ok",
    )
    return {"success": True, "result": result}
