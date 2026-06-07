"""数据增强方法注册表 — 集中定义所有增强步骤的元数据与训练管线代码片段。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal


AugmentationGroup = Literal["image", "bbox"]


@dataclass(frozen=True)
class AugmentationMethod:
    """单个数据增强方法的完整定义。"""

    type: str
    label: str
    description: str
    locked: bool
    group: AugmentationGroup
    default_params: dict[str, Any] = field(default_factory=dict)
    training_code: str = ""


class AugmentationMethodRegistry:
    """数据增强步骤注册表 — 与前端 augmentationTypes.ts 一一对应。"""

    _METHODS: dict[str, AugmentationMethod] = {
        "flip": AugmentationMethod(
            type="flip",
            label="翻转",
            description=(
                "随机水平、垂直或双向翻转整张图像，同步变换标注坐标。"
                "是最基础的几何增强，几乎适用于所有检测与分类任务，计算开销极低。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"direction": "horizontal"},
            training_code=(
                "direction = params.get('direction', 'horizontal')\n"
                "if direction in ('horizontal', 'both'):\n"
                "    img, labels = hflip(img, labels)\n"
                "if direction in ('vertical', 'both'):\n"
                "    img, labels = vflip(img, labels)"
            ),
        ),
        "rotate-90": AugmentationMethod(
            type="rotate-90",
            label="90° 旋转",
            description=(
                "随机将图像旋转 0°、90°、180° 或 270°，并相应调整标注框。"
                "适合目标朝向仅有正交变化的场景，如文档、PCB、货架陈列等。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={},
            training_code=(
                "k = random.randint(0, 3)\n"
                "img, labels = rotate90k(img, labels, k)"
            ),
        ),
        "crop": AugmentationMethod(
            type="crop",
            label="裁剪",
            description=(
                "随机裁剪图像的一部分，保留不低于设定面积比的有效区域，并裁剪框内标注。"
                "可模拟不同视距与局部观察，提升模型对目标局部特征的鲁棒性。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"min_area": 0.5},
            training_code=(
                "min_area = params.get('min_area', 0.5)\n"
                "img, labels = random_crop(img, labels, min_area_ratio=min_area)"
            ),
        ),
        "rotation": AugmentationMethod(
            type="rotation",
            label="旋转",
            description=(
                "在 ±指定角度范围内随机旋转图像，采用仿射变换并更新标注多边形/框。"
                "比 90° 旋转更灵活，适合目标可任意倾斜的场景；角度过大可能引入较多空白。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"degrees": 15},
            training_code=(
                "degrees = params.get('degrees', 15)\n"
                "angle = random.uniform(-degrees, degrees)\n"
                "img, labels = rotate(img, labels, angle)"
            ),
        ),
        "grayscale": AugmentationMethod(
            type="grayscale",
            label="灰度化",
            description=(
                "以给定概率将彩色图转为灰度，训练时随机出现彩色与灰度样本。"
                "使模型不过度依赖颜色特征，对光照变化更稳健。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"probability": 0.5},
            training_code=(
                "if random.random() < params.get('probability', 0.5):\n"
                "    img = to_grayscale_rgb(img)"
            ),
        ),
        "hue": AugmentationMethod(
            type="hue",
            label="色调",
            description=(
                "在 HSV 空间随机偏移色调，模拟不同色温、白平衡与染色差异。"
                "适合颜色是重要特征但现场光照色温变化大的场景。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"range": 20},
            training_code=(
                "delta = random.uniform(-params.get('range', 20), params.get('range', 20))\n"
                "img = adjust_hue(img, delta)"
            ),
        ),
        "saturation": AugmentationMethod(
            type="saturation",
            label="饱和度",
            description=(
                "随机提高或降低图像饱和度，模拟相机设置差异与材质反光。"
                "与色调、亮度增强配合可覆盖常见成像差异。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"range": 0.3},
            training_code=(
                "factor = 1 + random.uniform(-params.get('range', 0.3), params.get('range', 0.3))\n"
                "img = adjust_saturation(img, factor)"
            ),
        ),
        "brightness": AugmentationMethod(
            type="brightness",
            label="亮度",
            description=(
                "随机调整整体亮度，模拟曝光不足或过曝。"
                "工业现场常见光照波动，该增强可显著降低误检率。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"range": 0.2},
            training_code=(
                "factor = 1 + random.uniform(-params.get('range', 0.2), params.get('range', 0.2))\n"
                "img = adjust_brightness(img, factor)"
            ),
        ),
        "exposure": AugmentationMethod(
            type="exposure",
            label="曝光",
            description=(
                "模拟快门与 ISO 组合变化带来的曝光差异，效果类似亮度但曲线不同。"
                "适合户外、窗口边等动态范围较大的采集环境。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"range": 0.2},
            training_code=(
                "factor = 1 + random.uniform(-params.get('range', 0.2), params.get('range', 0.2))\n"
                "img = adjust_exposure(img, factor)"
            ),
        ),
        "blur": AugmentationMethod(
            type="blur",
            label="模糊",
            description=(
                "随机应用高斯模糊，核大小不超过设定上限，模拟失焦或运动轻微模糊。"
                "可提升对图像清晰度变化的容忍度；核过大可能削弱细节特征。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"max_kernel": 5},
            training_code=(
                "k = random.choice(range(3, params.get('max_kernel', 5) + 1, 2))\n"
                "img = gaussian_blur(img, k)"
            ),
        ),
        "noise": AugmentationMethod(
            type="noise",
            label="噪声",
            description=(
                "添加高斯噪声，标准差可配置，模拟传感器噪声与压缩 artifacts。"
                "对低照度、高 ISO 成像场景尤其有效。"
                "当前版本可直接使用。"
            ),
            locked=False,
            group="image",
            default_params={"std": 25},
            training_code=(
                "std = params.get('std', 25)\n"
                "img = add_gaussian_noise(img, std=std)"
            ),
        ),
        "cutout": AugmentationMethod(
            type="cutout",
            label="遮挡",
            description=(
                "随机在图像上遮挡若干矩形区域（Cutout / Random Erasing），迫使模型利用上下文。"
                "对分类与检测均有正则化效果；需升级至专业版后可用。"
            ),
            locked=True,
            group="image",
            default_params={"count": 5, "size": 0.1},
            training_code=(
                "img = random_cutout(img, n=params.get('count', 5),\n"
                "                    size_ratio=params.get('size', 0.1))"
            ),
        ),
        "mosaic": AugmentationMethod(
            type="mosaic",
            label="马赛克",
            description=(
                "将四张图像拼接为一张训练样本，并合并标注，源自 YOLO 系列常用技巧。"
                "可丰富小批量内的目标尺度与背景组合；需升级至专业版后可用。"
            ),
            locked=True,
            group="image",
            default_params={},
            training_code="batch = mosaic4(batch)",
        ),
        "motion-blur": AugmentationMethod(
            type="motion-blur",
            label="运动模糊",
            description=(
                "沿随机方向应用运动模糊核，模拟传送带、手持拍摄等相对运动造成的拖影。"
                "比高斯模糊更贴近产线动态场景；需升级至专业版后可用。"
            ),
            locked=True,
            group="image",
            default_params={"kernel_size": 7},
            training_code=(
                "img = motion_blur(img, kernel_size=params.get('kernel_size', 7))"
            ),
        ),
        "camera-gain": AugmentationMethod(
            type="camera-gain",
            label="相机增益",
            description=(
                "模拟增益（ISO）放大引入的泊松-高斯混合噪声，更贴近工业相机物理模型。"
                "适合与噪声增强互补使用；需升级至专业版后可用。"
            ),
            locked=True,
            group="image",
            default_params={"gain": 0.5},
            training_code=(
                "img = simulate_camera_gain(img, gain=params.get('gain', 0.5))"
            ),
        ),
        "bb-flip": AugmentationMethod(
            type="bb-flip",
            label="翻转",
            description=(
                "仅对标注框内区域进行翻转，保持背景不变，适合固定背景上的目标检测。"
                "可精细控制增强范围；需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_flip(img, labels)",
        ),
        "bb-rotate-90": AugmentationMethod(
            type="bb-rotate-90",
            label="90° 旋转",
            description=(
                "对每个标注框内图像独立做 90° 倍数旋转，背景区域保持原样。"
                "适合目标在固定视场中旋转的场景；需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_rotate90(img, labels)",
        ),
        "bb-crop": AugmentationMethod(
            type="bb-crop",
            label="裁剪",
            description=(
                "在边界框区域内随机裁剪，保留框内主要目标，减少背景干扰。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_random_crop(img, labels)",
        ),
        "bb-rotation": AugmentationMethod(
            type="bb-rotation",
            label="旋转",
            description=(
                "对每个边界框内区域做小幅随机旋转，不影响框外背景。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_rotate(img, labels)",
        ),
        "bb-brightness": AugmentationMethod(
            type="bb-brightness",
            label="亮度",
            description=(
                "仅调整边界框内区域的亮度，模拟目标自身反光变化而背景不变。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_brightness(img, labels)",
        ),
        "bb-exposure": AugmentationMethod(
            type="bb-exposure",
            label="曝光",
            description=(
                "仅对边界框内区域做曝光调整，适合固定光照背景下的目标曝光变化。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_exposure(img, labels)",
        ),
        "bb-blur": AugmentationMethod(
            type="bb-blur",
            label="模糊",
            description=(
                "仅对边界框内区域施加模糊，模拟目标失焦而背景清晰的情况。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_blur(img, labels)",
        ),
        "bb-noise": AugmentationMethod(
            type="bb-noise",
            label="噪声",
            description=(
                "仅向边界框内区域添加噪声，模拟目标区域传感器噪声而不影响背景。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_noise(img, labels)",
        ),
        "bb-motion-blur": AugmentationMethod(
            type="bb-motion-blur",
            label="运动模糊",
            description=(
                "仅对边界框内区域施加运动模糊，适合目标移动而背景静止的场景。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_motion_blur(img, labels)",
        ),
        "bb-camera-gain": AugmentationMethod(
            type="bb-camera-gain",
            label="相机增益",
            description=(
                "仅对边界框内区域模拟相机增益噪声，与全图 camera-gain 互补。"
                "需升级至专业版后可用。"
            ),
            locked=True,
            group="bbox",
            default_params={},
            training_code="img, labels = bbox_camera_gain(img, labels)",
        ),
    }

    @classmethod
    def all_types(cls) -> frozenset[str]:
        return frozenset(cls._METHODS.keys())

    @classmethod
    def get(cls, step_type: str) -> AugmentationMethod | None:
        return cls._METHODS.get(step_type)

    @classmethod
    def list_methods(cls) -> list[AugmentationMethod]:
        return list(cls._METHODS.values())

    @classmethod
    def validate_steps(cls, steps: list[dict[str, Any]]) -> list[str]:
        """校验数据增强步骤列表，返回错误信息列表（空 = 合法）。"""
        errors: list[str] = []
        for i, step in enumerate(steps):
            step_type = step.get("type")
            if not step_type:
                errors.append(f"步骤 {i}: 缺少 type 字段")
                continue
            method = cls.get(str(step_type))
            if method is None:
                errors.append(f"步骤 {i}: 未知的增强类型 '{step_type}'")
                continue
            if method.locked:
                errors.append(
                    f"步骤 {i}: '{method.label}' 需升级后可用，当前版本无法提交"
                )
                continue
            cls._validate_params(i, str(step_type), step, errors)
        return errors

    @classmethod
    def _validate_params(
        cls,
        index: int,
        step_type: str,
        step: dict[str, Any],
        errors: list[str],
    ) -> None:
        if step_type == "flip":
            direction = step.get("direction", "horizontal")
            if direction not in {"horizontal", "vertical", "both"}:
                errors.append(f"步骤 {index}: flip 方向无效 '{direction}'")
        elif step_type == "crop":
            min_area = step.get("min_area", 0.5)
            if not (0.1 <= min_area <= 1.0):
                errors.append(f"步骤 {index}: crop min_area 超出范围 [0.1, 1.0]")
        elif step_type == "rotation":
            degrees = step.get("degrees", 15)
            if not (1 <= degrees <= 180):
                errors.append(f"步骤 {index}: rotation degrees 超出范围 [1, 180]")
        elif step_type == "grayscale":
            prob = step.get("probability", 0.5)
            if not (0.0 <= prob <= 1.0):
                errors.append(f"步骤 {index}: grayscale probability 超出范围 [0, 1]")
        elif step_type == "hue":
            r = step.get("range", 20)
            if not (1 <= r <= 90):
                errors.append(f"步骤 {index}: hue range 超出范围 [1, 90]")
        elif step_type in {"saturation", "brightness", "exposure"}:
            r = step.get("range", 0.2)
            if not (0.05 <= r <= 1.0):
                errors.append(
                    f"步骤 {index}: {step_type} range 超出范围 [0.05, 1.0]"
                )
        elif step_type == "blur":
            k = step.get("max_kernel", 5)
            if not (3 <= k <= 15):
                errors.append(f"步骤 {index}: blur max_kernel 超出范围 [3, 15]")
        elif step_type == "noise":
            std = step.get("std", 25)
            if not (5 <= std <= 100):
                errors.append(f"步骤 {index}: noise std 超出范围 [5, 100]")

    @classmethod
    def build_training_pipeline(cls, steps: list[dict[str, Any]]) -> str:
        """根据步骤列表生成可嵌入训练脚本的数据增强管线代码。"""
        lines = [
            "# Auto-generated augmentation pipeline",
            "import random",
            "",
            "def apply_augmentation(img, labels, params_list):",
            "    for step in params_list:",
            "        params = step",
            "        t = step.get('type')",
        ]
        for method in cls._METHODS.values():
            if not method.training_code or method.locked:
                continue
            lines.append(f"        if t == '{method.type}':")
            for code_line in method.training_code.splitlines():
                lines.append(f"            {code_line}")
        lines.extend(["    return img, labels", ""])
        return "\n".join(lines)
