"""Billing service — subscriptions, prepaid packs, invoices, payments.

Orchestrates PaymentProvider + QuotaEnforcer + DB models.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import (
    BillingLedger,
    Invoice,
    PrepaidPack,
    Subscription,
    Workspace,
)
from app.services.payment import get_payment_provider
from app.services.workspace_tier import (
    BUSINESS_TIER,
    STANDARD_TIER,
    set_workspace_tier,
)


# Prepaid pack catalog (matches frontend PREPAID_PACKS)
PREPAID_PACK_CATALOG: list[dict[str, Any]] = [
    {
        "type": "starter",
        "credits": 10,
        "price_cents": 990,
        "currency": "CNY",
        "label": "入门包",
    },
    {
        "type": "pro",
        "credits": 50,
        "price_cents": 3990,
        "currency": "CNY",
        "label": "专业包",
    },
    {
        "type": "enterprise",
        "credits": 200,
        "price_cents": 12990,
        "currency": "CNY",
        "label": "企业包",
    },
]


def _next_month() -> datetime:
    now = datetime.now(timezone.utc)
    if now.month == 12:
        return now.replace(
            year=now.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0
        )
    return now.replace(
        month=now.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0
    )


def _invoice_number() -> str:
    now = datetime.now(timezone.utc)
    import uuid

    short = uuid.uuid4().hex[:6].upper()
    return f"WAVE-{now.strftime('%Y%m%d')}-{short}"


# ---------------------------------------------------------------------------
# Subscription lifecycle
# ---------------------------------------------------------------------------


def get_or_create_subscription(db: Session, workspace: Workspace) -> Subscription:
    existing = db.execute(
        select(Subscription).where(Subscription.workspace_id == workspace.id)
    ).scalar_one_or_none()
    if existing:
        return existing

    period_end = _next_month()
    sub = Subscription(
        workspace_id=workspace.id,
        plan_tier=workspace.plan_tier or STANDARD_TIER,
        status="active",
        current_period_end=period_end,
        payment_provider="stub",
    )
    db.add(sub)
    db.flush()
    return sub


def upgrade_subscription(
    db: Session,
    workspace: Workspace,
    new_tier: str,
    *,
    payment_provider: str = "stub",
    provider_subscription_id: str | None = None,
) -> dict[str, Any]:
    """Upgrade to a new tier, creating/updating subscription."""
    if new_tier not in (STANDARD_TIER, BUSINESS_TIER):
        raise ValueError(f"Invalid tier: {new_tier}")

    provider = get_payment_provider()
    sub = get_or_create_subscription(db, workspace)

    # Charge if upgrading to business
    invoice = None
    if new_tier == BUSINESS_TIER and sub.plan_tier != BUSINESS_TIER:
        amount = 19900  # CNY 199/mo standard price
        result = provider.create_charge(
            amount_cents=amount,
            currency="CNY",
            description=f"WAVE Business plan — {workspace.slug}",
            metadata={"workspace_id": workspace.id, "tier": new_tier},
        )
        if not result.ok:
            return {"ok": False, "error": result.error or "Payment failed"}

        # Create invoice
        invoice = Invoice(
            owner_id=workspace.owner_id,
            workspace_id=workspace.id,
            invoice_number=_invoice_number(),
            status="paid",
            amount_cents=amount,
            currency="CNY",
            description=f"Business plan upgrade — {workspace.slug}",
            items_json=json.dumps(
                [
                    {
                        "description": "WAVE Business Monthly",
                        "amount_cents": amount,
                        "quantity": 1,
                    }
                ]
            ),
            paid_at=datetime.now(timezone.utc),
            payment_provider=result.provider,
            provider_invoice_id=result.charge_id,
        )
        db.add(invoice)

    sub.plan_tier = new_tier
    sub.status = "active"
    sub.current_period_end = _next_month()
    sub.payment_provider = payment_provider
    if provider_subscription_id:
        sub.provider_subscription_id = provider_subscription_id
    db.flush()

    set_workspace_tier(db, workspace, new_tier)

    return {
        "ok": True,
        "subscription": _sub_to_dict(sub),
        "invoice": _invoice_to_dict(invoice) if invoice else None,
    }


def cancel_subscription(
    db: Session,
    workspace: Workspace,
    *,
    at_period_end: bool = True,
) -> dict[str, Any]:
    sub = get_or_create_subscription(db, workspace)
    now = datetime.now(timezone.utc)

    if at_period_end and sub.current_period_end:
        sub.cancel_at_period_end = 1
        sub.status = "active"  # stays active until period end
    else:
        sub.cancel_at_period_end = 0
        sub.status = "canceled"
        sub.canceled_at = now

    if sub.provider_subscription_id:
        provider = get_payment_provider()
        provider.cancel_subscription(sub.provider_subscription_id)

    db.flush()
    return {"ok": True, "subscription": _sub_to_dict(sub)}


def get_subscription_status(db: Session, workspace: Workspace) -> dict[str, Any]:
    sub = get_or_create_subscription(db, workspace)
    result = _sub_to_dict(sub)

    if sub.provider_subscription_id:
        provider = get_payment_provider()
        try:
            remote = provider.get_subscription_status(sub.provider_subscription_id)
            result["provider_status"] = remote
        except Exception:
            pass

    return result


# ---------------------------------------------------------------------------
# Prepaid packs
# ---------------------------------------------------------------------------


def get_pack_catalog() -> list[dict[str, Any]]:
    return PREPAID_PACK_CATALOG


def purchase_pack(
    db: Session,
    workspace: Workspace,
    pack_type: str,
    *,
    user_id: int,
) -> dict[str, Any]:
    catalog = {p["type"]: p for p in PREPAID_PACK_CATALOG}
    pack_def = catalog.get(pack_type)
    if not pack_def:
        return {"ok": False, "error": f"Unknown pack type: {pack_type}"}

    provider = get_payment_provider()
    result = provider.create_charge(
        amount_cents=pack_def["price_cents"],
        currency=pack_def["currency"],
        description=f"WAVE {pack_def['label']} — {workspace.slug}",
        metadata={"workspace_id": workspace.id, "pack_type": pack_type},
    )
    if not result.ok:
        return {"ok": False, "error": result.error or "Payment failed"}

    pack = PrepaidPack(
        owner_id=user_id,
        workspace_id=workspace.id,
        pack_type=pack_type,
        credits=pack_def["credits"],
        price_cents=pack_def["price_cents"],
        currency=pack_def["currency"],
        status="active",
        payment_provider=result.provider,
        provider_charge_id=result.charge_id,
        expires_at=datetime.now(timezone.utc) + timedelta(days=365),
    )
    db.add(pack)

    # Invoice
    invoice = Invoice(
        owner_id=user_id,
        workspace_id=workspace.id,
        invoice_number=_invoice_number(),
        status="paid",
        amount_cents=pack_def["price_cents"],
        currency=pack_def["currency"],
        description=f"Prepaid pack: {pack_def['label']}",
        items_json=json.dumps(
            [
                {
                    "description": pack_def["label"],
                    "amount_cents": pack_def["price_cents"],
                    "quantity": 1,
                }
            ]
        ),
        paid_at=datetime.now(timezone.utc),
        payment_provider=result.provider,
        provider_invoice_id=result.charge_id,
    )
    db.add(invoice)
    db.flush()

    return {
        "ok": True,
        "pack": _pack_to_dict(pack),
        "invoice": _invoice_to_dict(invoice),
    }


def list_packs(db: Session, workspace_id: int) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(PrepaidPack)
            .where(PrepaidPack.workspace_id == workspace_id)
            .order_by(PrepaidPack.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [_pack_to_dict(r) for r in rows]


# ---------------------------------------------------------------------------
# Invoices
# ---------------------------------------------------------------------------


def list_invoices(db: Session, workspace_id: int) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(Invoice)
            .where(Invoice.workspace_id == workspace_id)
            .order_by(Invoice.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [_invoice_to_dict(r) for r in rows]


def get_invoice(db: Session, invoice_id: str) -> dict[str, Any] | None:
    inv = db.get(Invoice, invoice_id)
    if not inv:
        return None
    return _invoice_to_dict(inv)


# ---------------------------------------------------------------------------
# Ledger
# ---------------------------------------------------------------------------


def record_ledger_entry(
    db: Session,
    *,
    owner_id: int,
    entry_type: str,
    amount_cents: int,
    description: str = "",
    session_id: str | None = None,
) -> BillingLedger:
    from app.db_models import BillingAccount

    account = db.execute(
        select(BillingAccount).where(BillingAccount.owner_id == owner_id)
    ).scalar_one_or_none()
    if not account:
        account = BillingAccount(owner_id=owner_id, currency="CNY", balance_cents=10000)
        db.add(account)
        db.flush()

    account.balance_cents += amount_cents  # negative = charge, positive = top-up
    entry = BillingLedger(
        owner_id=owner_id,
        session_id=session_id,
        entry_type=entry_type,
        amount_cents=amount_cents,
        balance_after_cents=account.balance_cents,
        frozen_after_cents=account.frozen_cents,
        description=description,
    )
    db.add(entry)
    db.flush()
    return entry


# ---------------------------------------------------------------------------
# Serialization helpers
# ---------------------------------------------------------------------------


def _sub_to_dict(sub: Subscription) -> dict[str, Any]:
    return {
        "id": sub.id,
        "workspace_id": sub.workspace_id,
        "plan_tier": sub.plan_tier,
        "status": sub.status,
        "current_period_end": (
            sub.current_period_end.isoformat() if sub.current_period_end else None
        ),
        "canceled_at": sub.canceled_at.isoformat() if sub.canceled_at else None,
        "cancel_at_period_end": bool(sub.cancel_at_period_end),
        "payment_provider": sub.payment_provider,
        "created_at": sub.created_at.isoformat() if sub.created_at else None,
    }


def _pack_to_dict(pack: PrepaidPack) -> dict[str, Any]:
    return {
        "id": pack.id,
        "pack_type": pack.pack_type,
        "credits": pack.credits,
        "price_cents": pack.price_cents,
        "currency": pack.currency,
        "status": pack.status,
        "consumed_credits": pack.consumed_credits,
        "remaining_credits": pack.credits - pack.consumed_credits,
        "expires_at": pack.expires_at.isoformat() if pack.expires_at else None,
        "created_at": pack.created_at.isoformat() if pack.created_at else None,
    }


def _invoice_to_dict(inv: Invoice) -> dict[str, Any]:
    items = None
    if inv.items_json:
        try:
            items = json.loads(inv.items_json)
        except (json.JSONDecodeError, TypeError):
            pass
    return {
        "id": inv.id,
        "invoice_number": inv.invoice_number,
        "status": inv.status,
        "amount_cents": inv.amount_cents,
        "currency": inv.currency,
        "description": inv.description,
        "items": items,
        "paid_at": inv.paid_at.isoformat() if inv.paid_at else None,
        "due_date": inv.due_date.isoformat() if inv.due_date else None,
        "created_at": inv.created_at.isoformat() if inv.created_at else None,
    }
