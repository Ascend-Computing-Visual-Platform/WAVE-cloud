"""Tenant tier HTTP-oriented exceptions (handled in main.py)."""

from __future__ import annotations


class TierRequiredError(Exception):
    def __init__(self, *, required: str, current: str, upgrade_url: str) -> None:
        self.required = required
        self.current = current
        self.upgrade_url = upgrade_url
        super().__init__(f"Tier {required} required (current: {current})")


class FeatureNotEnabledError(Exception):
    def __init__(self, *, feature: str) -> None:
        self.feature = feature
        super().__init__(f"Feature not enabled: {feature}")


class TierDowngradeBlockedError(Exception):
    def __init__(self, *, blockers: list[dict[str, str]]) -> None:
        self.blockers = blockers
        super().__init__("Tier downgrade blocked")
