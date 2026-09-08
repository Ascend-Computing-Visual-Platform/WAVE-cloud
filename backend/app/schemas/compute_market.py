from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.task_spec import TaskSpec

ComputeMarketProvider = Literal["autodl", "huawei_cloud", "aliyun_cloud"]
ComputeChip = Literal[
    "V100",
    "A100",
    "RTX 3080",
    "RTX 3090",
    "RTX 4080",
    "RTX 4090",
    "RTX 5090",
    "RTX 5090D",
    "H800",
    "RTX PRO 6000",
    "RTX 4090D",
    "Ascend 910B",
    "Ascend 910B2",
    "Ascend 310P",
]


class ComputeSkuOut(BaseModel):
    id: str
    provider: ComputeMarketProvider
    provider_label: str
    chip: ComputeChip
    gpu_memory_gb: int
    cpu_cores: int
    memory_gb: int
    system_disk_gb: int
    data_disk_gb: int
    region: str
    image: str
    price_cents_per_hour: int
    currency: str = "CNY"
    available_count: int
    enabled: bool = True
    mock_price: bool = True
    notes: list[str] = Field(default_factory=list)


class RuntimePlanOut(BaseModel):
    min_vram_gb: int
    recommended_vram_gb: int
    cpu_cores: int
    memory_gb: int
    system_disk_gb: int
    data_disk_gb: int
    image: str
    reason: list[str]


class ComputeQuoteRequest(BaseModel):
    task_spec: TaskSpec
    provider: ComputeMarketProvider | None = None
    chip: ComputeChip | None = None
    max_hours: float | None = Field(default=None, gt=0, le=168)


class ComputeQuoteOut(BaseModel):
    selected_sku: ComputeSkuOut | None
    alternatives: list[ComputeSkuOut]
    runtime_plan: RuntimePlanOut
    estimated_cost_cents: int
    currency: str = "CNY"
    max_hours: float
    enough_balance: bool | None = None
    warnings: list[str] = Field(default_factory=list)


class ComputeSessionCreate(BaseModel):
    task_spec: TaskSpec
    sku_id: str
    max_hours: float = Field(default=1.0, gt=0, le=168)
    job_id: str | None = None


class ComputeArtifactDownloadRequest(BaseModel):
    artifact_uri: str = Field(min_length=1, max_length=2048)


class ComputeArtifactVerifyRequest(BaseModel):
    artifact_uri: str = Field(min_length=1, max_length=2048)


class BillingAccountOut(BaseModel):
    currency: str = "CNY"
    balance_cents: int
    frozen_cents: int
    available_cents: int
    mock: bool = True


class BillingGrantRequest(BaseModel):
    amount_cny: float = Field(gt=0, le=100000)


class BillingMockGrantRequest(BaseModel):
    amount_cents: int = Field(gt=0, le=10_000_000)
    idempotency_key: str = Field(
        min_length=8,
        max_length=128,
        pattern=r"^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$",
    )


class AutoDLWalletBalanceOut(BaseModel):
    currency: str = "CNY"
    cash_balance_milli_cny: int
    voucher_balance_milli_cny: int
    available_milli_cny: int
    accumulate_milli_cny: int
    source: Literal["autodl"] = "autodl"
    recharge_url: str = "https://www.autodl.com/console/homepage/personal"


class HuaweiWalletBalanceOut(BaseModel):
    currency: str = "CNY"
    cash_balance_milli_cny: int
    bonus_balance_milli_cny: int
    deposit_balance_milli_cny: int
    credit_limit_milli_cny: int
    debt_milli_cny: int
    available_milli_cny: int
    source: Literal["huawei_bss"] = "huawei_bss"
    billing_url: str
    recharge_url: str


class ComputeSessionOut(BaseModel):
    id: str
    provider: ComputeMarketProvider
    sku_id: str
    chip: ComputeChip
    status: str
    instance_id: str | None
    job_id: str | None
    max_hours: float
    price_cents_per_hour: int
    estimated_hold_cents: int
    actual_cost_cents: int
    runtime_plan: RuntimePlanOut
    provider_payload: dict
    created_at: str | None
    started_at: str | None
    stopped_at: str | None
