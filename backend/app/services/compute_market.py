from __future__ import annotations

from dataclasses import dataclass
import math

from app.schemas.compute_market import ComputeQuoteOut, ComputeSkuOut, RuntimePlanOut
from app.schemas.task_spec import TaskSpec


@dataclass(frozen=True)
class ComputeSku:
    id: str
    provider: str
    provider_label: str
    chip: str
    gpu_memory_gb: int
    cpu_cores: int
    memory_gb: int
    system_disk_gb: int
    data_disk_gb: int
    region: str
    image: str
    price_cents_per_hour: int
    available_count: int
    notes: tuple[str, ...] = ()

    def to_out(self) -> ComputeSkuOut:
        return ComputeSkuOut(
            id=self.id,
            provider=self.provider,  # type: ignore[arg-type]
            provider_label=self.provider_label,
            chip=self.chip,  # type: ignore[arg-type]
            gpu_memory_gb=self.gpu_memory_gb,
            cpu_cores=self.cpu_cores,
            memory_gb=self.memory_gb,
            system_disk_gb=self.system_disk_gb,
            data_disk_gb=self.data_disk_gb,
            region=self.region,
            image=self.image,
            price_cents_per_hour=self.price_cents_per_hour,
            available_count=self.available_count,
            notes=list(self.notes),
        )


DEFAULT_IMAGE = "wave-yolo-pytorch-2.4-cuda-12.4"

_SKUS: tuple[ComputeSku, ...] = (
    ComputeSku(
        "autodl-rtx-3080",
        "autodl",
        "AutoDL",
        "RTX 3080",
        10,
        6,
        32,
        50,
        80,
        "华北/华东可用区",
        DEFAULT_IMAGE,
        120,
        0,
        ("AutoDL Pro API 当前未公开 RTX 3080 规格 ID。",),
    ),
    ComputeSku(
        "autodl-rtx-3090",
        "autodl",
        "AutoDL",
        "RTX 3090",
        48,
        8,
        64,
        50,
        120,
        "华北/华东可用区",
        DEFAULT_IMAGE,
        160,
        2,
    ),
    ComputeSku(
        "autodl-rtx-4080",
        "autodl",
        "AutoDL",
        "RTX 4080",
        32,
        8,
        48,
        50,
        120,
        "华北/华东可用区",
        DEFAULT_IMAGE,
        180,
        1,
    ),
    ComputeSku(
        "autodl-rtx-4090",
        "autodl",
        "AutoDL",
        "RTX 4090",
        48,
        12,
        80,
        50,
        160,
        "华北/华东可用区",
        DEFAULT_IMAGE,
        220,
        1,
    ),
    ComputeSku(
        "autodl-rtx-5090",
        "autodl",
        "AutoDL",
        "RTX 5090",
        32,
        16,
        96,
        80,
        200,
        "华北/华东可用区",
        DEFAULT_IMAGE,
        320,
        1,
        ("模拟 SKU，真实接入时以供应商库存与镜像为准。",),
    ),
    ComputeSku(
        "autodl-rtx-5090d",
        "autodl",
        "AutoDL",
        "RTX 5090D",
        32,
        16,
        96,
        80,
        200,
        "华北/华东可用区",
        DEFAULT_IMAGE,
        300,
        0,
        ("AutoDL Pro API 当前未公开 RTX 5090D 规格 ID。",),
    ),
    ComputeSku(
        "autodl-h800",
        "autodl",
        "AutoDL",
        "H800",
        80,
        16,
        128,
        80,
        200,
        "AutoDL 自动调度",
        DEFAULT_IMAGE,
        500,
        1,
        ("模拟价格和库存；真实创建使用官方规格 h800。",),
    ),
    ComputeSku(
        "autodl-rtx-pro-6000",
        "autodl",
        "AutoDL",
        "RTX PRO 6000",
        96,
        16,
        128,
        80,
        200,
        "AutoDL 自动调度",
        DEFAULT_IMAGE,
        480,
        1,
        ("模拟价格和库存；真实创建使用官方规格 pro6000-p。",),
    ),
    ComputeSku(
        "autodl-rtx-4090d",
        "autodl",
        "AutoDL",
        "RTX 4090D",
        24,
        12,
        80,
        50,
        160,
        "AutoDL 自动调度",
        DEFAULT_IMAGE,
        240,
        1,
        ("模拟价格和库存；真实创建使用官方规格 4090D。",),
    ),
    ComputeSku(
        "huawei-rtx-3080",
        "huawei_cloud",
        "华为云",
        "RTX 3080",
        10,
        8,
        32,
        80,
        100,
        "cn-north-4",
        "wave-modelarts-yolo-cuda",
        150,
        0,
        ("模拟华为云统一账号 SKU，真实规格需映射 ECS/ModelArts 资源池。",),
    ),
    ComputeSku(
        "huawei-rtx-3090",
        "huawei_cloud",
        "华为云",
        "RTX 3090",
        24,
        12,
        64,
        80,
        160,
        "cn-north-4",
        "wave-modelarts-yolo-cuda",
        210,
        0,
        ("模拟华为云统一账号 SKU，真实规格需映射 ECS/ModelArts 资源池。",),
    ),
    ComputeSku(
        "huawei-rtx-4090",
        "huawei_cloud",
        "华为云",
        "RTX 4090",
        24,
        16,
        96,
        80,
        200,
        "cn-north-4",
        "wave-modelarts-yolo-cuda",
        280,
        0,
        ("当前模拟库存为 0，用于提示用户切换平台或芯片。",),
    ),
    ComputeSku(
        "huawei-rtx-5090d",
        "huawei_cloud",
        "华为云",
        "RTX 5090D",
        32,
        16,
        128,
        100,
        240,
        "cn-north-4",
        "wave-modelarts-yolo-cuda",
        360,
        0,
        ("模拟 SKU，真实规格需按华为云资源池实际可售实例配置。",),
    ),
    # --- 真实 ModelArts 规格 (Phase 4) ---
    # 映射到华为云 ModelArts 实际资源池可售规格
    # 规格代码参见: https://support.huaweicloud.com/modelarts_faq/modelarts_05_0044.html
    ComputeSku(
        "huawei-modelarts-v100",
        "huawei_cloud",
        "华为云",
        "V100",
        32,
        8,
        64,
        80,
        200,
        "cn-north-4",
        "swr.cn-north-4.myhuaweicloud.com/wave/yolo-trainer:v1",
        210,
        2,
        ("ModelArts V100-32G (modelarts.vm.gpu.v100nv32)",),
    ),
    ComputeSku(
        "huawei-modelarts-a100",
        "huawei_cloud",
        "华为云",
        "A100",
        40,
        12,
        96,
        80,
        300,
        "cn-north-4",
        "swr.cn-north-4.myhuaweicloud.com/wave/yolo-trainer:v1",
        350,
        1,
        ("ModelArts A100-40G (modelarts.vm.gpu.a100)",),
    ),
    ComputeSku(
        "huawei-modelarts-ascend910b",
        "huawei_cloud",
        "华为云",
        "Ascend 910B",
        64,
        16,
        128,
        100,
        400,
        "cn-north-4",
        "swr.cn-north-4.myhuaweicloud.com/wave/yolo-trainer-ascend:v1",
        300,
        1,
        (
            "ModelArts Ascend 910B (modelarts.vm.npu.ascend910b) — CANN 镜像, engine=mindspore, accelerator=ascend",
        ),
    ),
    ComputeSku(
        "aliyun-rtx-3080",
        "aliyun_cloud",
        "阿里云",
        "RTX 3080",
        10,
        8,
        32,
        80,
        100,
        "cn-hangzhou",
        "wave-pai-yolo-cuda",
        145,
        1,
        ("模拟阿里云统一账号 SKU，真实规格需映射 PAI DLC/ECS GPU 资源。",),
    ),
    ComputeSku(
        "aliyun-rtx-3090",
        "aliyun_cloud",
        "阿里云",
        "RTX 3090",
        24,
        12,
        64,
        80,
        160,
        "cn-hangzhou",
        "wave-pai-yolo-cuda",
        205,
        1,
        ("模拟阿里云统一账号 SKU，真实规格需映射 PAI DLC/ECS GPU 资源。",),
    ),
    ComputeSku(
        "aliyun-rtx-4090",
        "aliyun_cloud",
        "阿里云",
        "RTX 4090",
        24,
        16,
        96,
        80,
        200,
        "cn-hangzhou",
        "wave-pai-yolo-cuda",
        275,
        1,
        ("模拟阿里云统一账号 SKU，真实库存和镜像以 PAI/ECS 可售规格为准。",),
    ),
    ComputeSku(
        "aliyun-rtx-5090d",
        "aliyun_cloud",
        "阿里云",
        "RTX 5090D",
        32,
        16,
        128,
        100,
        240,
        "cn-hangzhou",
        "wave-pai-yolo-cuda",
        350,
        0,
        ("当前模拟库存为 0，用于提示用户切换平台或芯片。",),
    ),
)


_PROVIDER_PRIORITY = {"autodl": 0, "huawei_cloud": 1, "aliyun_cloud": 2}
_CHIP_PRIORITY = {
    "V100": 0,
    "A100": 1,
    "RTX 3080": 2,
    "RTX 4080": 3,
    "RTX 3090": 4,
    "RTX 4090": 5,
    "RTX 4090D": 6,
    "RTX 5090": 7,
    "H800": 8,
    "RTX PRO 6000": 9,
    "RTX 5090D": 10,
}


def list_skus(
    provider: str | None = None, chip: str | None = None
) -> list[ComputeSkuOut]:
    return [sku.to_out() for sku in _filter_skus(provider=provider, chip=chip)]


def get_sku(sku_id: str) -> ComputeSku | None:
    return next(
        (sku for sku in _SKUS if sku.id == sku_id and sku.available_count > 0), None
    )


def quote_compute(
    task_spec: TaskSpec,
    provider: str | None = None,
    chip: str | None = None,
    max_hours: float | None = None,
    available_balance_cents: int | None = None,
    real_autodl_balance: bool = False,
    real_balance_provider: str | None = None,
    available_sku_ids: set[str] | None = None,
) -> ComputeQuoteOut:
    runtime_plan = estimate_runtime_plan(task_spec)
    hours = float(max_hours or task_spec.compute.max_hours or 1.0)
    balance_provider = real_balance_provider or (
        "AutoDL" if real_autodl_balance else None
    )
    warnings = (
        [
            f"{balance_provider} 余额为官方实时数据；规格库存和小时单价仍为本地参考，"
            f"最终以 {balance_provider} 创建结果与账单为准。"
        ]
        if balance_provider
        else ["当前为模拟余额与模拟价格，不会发起真实支付或真实云资源开机。"]
    )

    matching = _filter_skus(provider=provider, chip=chip)
    eligible = [
        sku
        for sku in matching
        if sku.available_count > 0
        and (available_sku_ids is None or sku.id in available_sku_ids)
        and sku.gpu_memory_gb >= runtime_plan.min_vram_gb
    ]
    selected = _sort_skus(eligible)[0] if eligible else None

    alternatives = [
        sku
        for sku in _sort_skus(_SKUS)
        if sku.available_count > 0
        and (available_sku_ids is None or sku.id in available_sku_ids)
        and sku.gpu_memory_gb >= runtime_plan.min_vram_gb
        and (selected is None or sku.id != selected.id)
    ][:5]

    if chip and not selected:
        warnings.append(f"{chip} 当前没有满足条件的空闲实例，请切换芯片或平台。")
    if provider and not selected:
        warnings.append(
            "所选平台当前没有满足条件的空闲实例，请切换供应商或降低训练规格。"
        )
    if selected and selected.gpu_memory_gb < runtime_plan.recommended_vram_gb:
        warnings.append(
            "所选 GPU 满足最低要求，但可能需要降低 batch 或 imgsz 以避免显存不足。"
        )

    estimated_cost_cents = estimate_cost_cents(
        selected.price_cents_per_hour if selected else 0,
        hours,
    )
    enough_balance = (
        None
        if available_balance_cents is None
        else available_balance_cents >= estimated_cost_cents
    )
    if enough_balance is False:
        warnings.append(
            f"{balance_provider} 真实可用余额低于本地费用估算，请前往云平台充值或降低最长使用时长。"
            if balance_provider
            else "模拟余额不足，需先进行测试充值或降低最长使用时长。"
        )

    return ComputeQuoteOut(
        selected_sku=selected.to_out() if selected else None,
        alternatives=[sku.to_out() for sku in alternatives],
        runtime_plan=runtime_plan,
        estimated_cost_cents=estimated_cost_cents,
        max_hours=hours,
        enough_balance=enough_balance,
        warnings=warnings,
    )


def estimate_runtime_plan(task_spec: TaskSpec) -> RuntimePlanOut:
    reasons: list[str] = []
    imgsz = task_spec.train.imgsz
    batch = task_spec.train.batch
    batch_value = 8 if batch == "auto" else int(batch)
    min_vram = 10

    if task_spec.task_type in {"detect", "track"}:
        reasons.append("检测/跟踪任务按 YOLO 类模型估算基础显存。")
        min_vram = max(min_vram, 10)
    if task_spec.task_type == "segment":
        reasons.append("分割任务会增加掩码分支开销。")
        min_vram = max(min_vram, 16)
    if imgsz >= 1024:
        reasons.append("图像尺寸 >=1024，显存需求显著增加。")
        min_vram = max(min_vram, 24)
    elif imgsz >= 768:
        reasons.append("图像尺寸 >=768，建议使用 16GB 以上显存。")
        min_vram = max(min_vram, 16)
    if batch_value >= 32:
        reasons.append("batch >=32，建议使用 24GB 以上显存。")
        min_vram = max(min_vram, 24)
    elif batch_value >= 16:
        reasons.append("batch >=16，建议使用 16GB 以上显存。")
        min_vram = max(min_vram, 16)
    if task_spec.compression.distill.enabled:
        reasons.append("蒸馏会同时加载 teacher/student，预留额外显存。")
        min_vram = max(min_vram, 24)

    recommended = 16 if min_vram <= 10 else min_vram
    if min_vram >= 24:
        recommended = 32 if imgsz >= 1280 or batch_value >= 32 else 24

    data_disk = max(80, int(math.ceil(imgsz / 640 * 80)))
    if task_spec.train.epochs >= 200:
        data_disk += 40
        reasons.append("epochs 较高，预留更多 checkpoints 与日志空间。")
    if task_spec.export.formats:
        data_disk += 20
        reasons.append("导出模型会占用额外 artifacts 空间。")

    memory_gb = 64 if min_vram >= 24 else 32
    cpu_cores = 12 if min_vram >= 24 else 8
    system_disk = 80 if min_vram >= 24 else 50

    return RuntimePlanOut(
        min_vram_gb=min_vram,
        recommended_vram_gb=recommended,
        cpu_cores=cpu_cores,
        memory_gb=memory_gb,
        system_disk_gb=system_disk,
        data_disk_gb=data_disk,
        image=DEFAULT_IMAGE,
        reason=reasons or ["使用默认轻量训练资源估算。"],
    )


def estimate_cost_cents(price_cents_per_hour: int, hours: float) -> int:
    return int(math.ceil(price_cents_per_hour * hours))


def _filter_skus(
    provider: str | None = None, chip: str | None = None
) -> list[ComputeSku]:
    return _sort_skus(
        sku
        for sku in _SKUS
        if (provider is None or sku.provider == provider)
        and (chip is None or sku.chip == chip)
    )


def _sort_skus(skus) -> list[ComputeSku]:
    return sorted(
        skus,
        key=lambda sku: (
            sku.available_count <= 0,
            sku.gpu_memory_gb,
            sku.price_cents_per_hour,
            _PROVIDER_PRIORITY.get(sku.provider, 99),
            _CHIP_PRIORITY.get(sku.chip, 99),
        ),
    )
