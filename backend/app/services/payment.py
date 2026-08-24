"""Payment provider abstraction — pluggable providers (stub, Stripe, Alipay).

All amounts in cents; all providers return a PaymentResult dataclass.
Set WAVE_PAYMENT_PROVIDER=stripe and STRIPE_SECRET_KEY to enable real payments.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

from app.config import get_settings


@dataclass
class PaymentResult:
    ok: bool
    provider: str
    mode: str  # live | simulation
    charge_id: str | None = None
    invoice_id: str | None = None
    amount_cents: int = 0
    currency: str = "CNY"
    error: str | None = None
    raw: dict[str, Any] | None = None


class PaymentProvider(ABC):
    """Abstract payment provider interface."""

    name: str

    @abstractmethod
    def create_charge(
        self,
        amount_cents: int,
        currency: str,
        description: str,
        metadata: dict[str, Any] | None = None,
    ) -> PaymentResult: ...

    @abstractmethod
    def create_subscription(
        self,
        plan_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> PaymentResult: ...

    @abstractmethod
    def cancel_subscription(self, subscription_id: str) -> PaymentResult: ...

    @abstractmethod
    def get_subscription_status(self, subscription_id: str) -> dict[str, Any]: ...


class StubPaymentProvider(PaymentProvider):
    """Development provider — always succeeds, no real charges."""

    name = "stub"

    def create_charge(
        self,
        amount_cents: int,
        currency: str,
        description: str,
        metadata: dict[str, Any] | None = None,
    ) -> PaymentResult:
        import uuid

        return PaymentResult(
            ok=True,
            provider=self.name,
            mode="simulation",
            charge_id=f"stub_ch_{uuid.uuid4().hex[:16]}",
            amount_cents=amount_cents,
            currency=currency,
        )

    def create_subscription(
        self,
        plan_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> PaymentResult:
        import uuid

        return PaymentResult(
            ok=True,
            provider=self.name,
            mode="simulation",
            charge_id=f"stub_sub_{uuid.uuid4().hex[:16]}",
        )

    def cancel_subscription(self, subscription_id: str) -> PaymentResult:
        return PaymentResult(
            ok=True,
            provider=self.name,
            mode="simulation",
        )

    def get_subscription_status(self, subscription_id: str) -> dict[str, Any]:
        return {
            "id": subscription_id,
            "status": "active",
            "current_period_end": None,
            "provider": self.name,
            "mode": "simulation",
        }


class StripePaymentProvider(PaymentProvider):
    """Stripe payment provider — requires STRIPE_SECRET_KEY."""

    name = "stripe"

    def _client(self):
        import stripe
        from app.config import get_settings

        s = get_settings()
        key = getattr(s, "stripe_secret_key", None)
        if not key:
            raise RuntimeError("STRIPE_SECRET_KEY not configured")
        stripe.api_key = key
        return stripe

    def create_charge(
        self,
        amount_cents: int,
        currency: str,
        description: str,
        metadata: dict[str, Any] | None = None,
    ) -> PaymentResult:
        try:
            stripe = self._client()
            intent = stripe.PaymentIntent.create(
                amount=amount_cents,
                currency=currency.lower(),
                description=description,
                metadata=metadata or {},
            )
            return PaymentResult(
                ok=True,
                provider=self.name,
                mode="live",
                charge_id=intent.id,
                amount_cents=amount_cents,
                currency=currency,
                raw={"client_secret": intent.client_secret},
            )
        except Exception as exc:
            return PaymentResult(
                ok=False,
                provider=self.name,
                mode="live",
                error=str(exc),
            )

    def create_subscription(
        self,
        plan_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> PaymentResult:
        try:
            stripe = self._client()
            sub = stripe.Subscription.create(
                items=[{"price": plan_id}],
                metadata=metadata or {},
            )
            return PaymentResult(
                ok=True,
                provider=self.name,
                mode="live",
                charge_id=sub.id,
                raw={"status": sub.status},
            )
        except Exception as exc:
            return PaymentResult(
                ok=False,
                provider=self.name,
                mode="live",
                error=str(exc),
            )

    def cancel_subscription(self, subscription_id: str) -> PaymentResult:
        try:
            stripe = self._client()
            sub = stripe.Subscription.delete(subscription_id)
            return PaymentResult(
                ok=True,
                provider=self.name,
                mode="live",
                raw={"status": sub.status},
            )
        except Exception as exc:
            return PaymentResult(
                ok=False,
                provider=self.name,
                mode="live",
                error=str(exc),
            )

    def get_subscription_status(self, subscription_id: str) -> dict[str, Any]:
        try:
            stripe = self._client()
            sub = stripe.Subscription.retrieve(subscription_id)
            return {
                "id": sub.id,
                "status": sub.status,
                "current_period_end": (
                    sub.current_period_end.isoformat()
                    if hasattr(sub, "current_period_end") and sub.current_period_end
                    else None
                ),
                "provider": self.name,
                "mode": "live",
            }
        except Exception:
            return {
                "id": subscription_id,
                "status": "unknown",
                "provider": self.name,
                "mode": "live",
            }


_PROVIDERS: dict[str, PaymentProvider] = {
    "stub": StubPaymentProvider(),
}


def get_payment_provider() -> PaymentProvider:
    settings = get_settings()
    name = getattr(settings, "wave_payment_provider", None) or "stub"
    if name not in _PROVIDERS:
        if name == "stripe":
            _PROVIDERS["stripe"] = StripePaymentProvider()
        else:
            _PROVIDERS[name] = StubPaymentProvider()
    return _PROVIDERS[name]
