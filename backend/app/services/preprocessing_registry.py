"""预处理方法注册表 — 集中定义所有预处理步骤的元数据与训练管线代码片段。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class PreprocessingMethod:
    """单个预处理方法的完整定义。"""

    type: str
    label: str
    description: str
    locked: bool
    """False = 当前版本可直接使用；True = 需升级后可用。"""
    implemented: bool
    """服务端是否已实现图像处理逻辑。"""
    default_params: dict[str, Any] = field(default_factory=dict)
    training_code: str = ""
    """用于训练数据导出 / 离线管线的 Python 代码模板。"""


class PreprocessingMethodRegistry:
    """预处理步骤注册表 — 与前端 preprocessingTypes.ts 一一对应。"""

    _METHODS: dict[str, PreprocessingMethod] = {
        "auto-orient": PreprocessingMethod(
            type="auto-orient",
            label="自动定向",
            description=(
                "读取 EXIF 方向标签并自动旋转图片，使目标以正确朝向呈现。"
                "适用于手机或相机拍摄、方向不一致的数据集，可避免模型学习到错误的朝向关联。"
                "当前版本可直接使用。"
            ),
            locked=False,
            implemented=True,
            default_params={},
            training_code=(
                "from PIL import ImageOps\n"
                "img = ImageOps.exif_transpose(img) or img"
            ),
        ),
        "resize": PreprocessingMethod(
            type="resize",
            label="调整大小",
            description=(
                "将图片统一缩放到指定宽高，支持拉伸、等比填充与居中裁剪三种策略。"
                "统一输入尺寸可稳定 batch 训练并控制显存占用，是训练前的常用步骤。"
                "当前版本可直接使用。"
            ),
            locked=False,
            implemented=True,
            default_params={"width": 512, "height": 512, "strategy": "stretch"},
            training_code=(
                "# strategy: stretch | fit | fill\n"
                "w, h = params['width'], params['height']\n"
                "if params['strategy'] == 'stretch':\n"
                "    img = img.resize((w, h), Image.LANCZOS)\n"
                "elif params['strategy'] == 'fit':\n"
                "    img.thumbnail((w, h), Image.LANCZOS)\n"
                "else:\n"
                "    img = ImageOps.fit(img, (w, h), method=Image.LANCZOS)"
            ),
        ),
        "grayscale": PreprocessingMethod(
            type="grayscale",
            label="灰度化",
            description=(
                "将 RGB 彩色图转换为灰度后再转回三通道，使模型仅关注亮度与纹理信息。"
                "适合工业检测、文档识别等颜色干扰较少的场景，可略微加速训练。"
                "当前版本可直接使用。"
            ),
            locked=False,
            implemented=True,
            default_params={},
            training_code="img = img.convert('L').convert('RGB')",
        ),
        "contrast": PreprocessingMethod(
            type="contrast",
            label="自动对比度",
            description=(
                "通过 CLAHE 自适应对比度或全局直方图均衡化增强图像明暗层次。"
                "对光照不均、对比度偏低的工业现场图像尤为有效，有助于突出缺陷与边缘。"
                "当前版本可直接使用。"
            ),
            locked=False,
            implemented=True,
            default_params={"method": "clahe", "clip_limit": 2.0},
            training_code=(
                "if params.get('method') == 'histeq':\n"
                "    img = ImageOps.equalize(img)\n"
                "else:\n"
                "    clip = params.get('clip_limit', 2.0)\n"
                "    img = ImageOps.autocontrast(img, cutoff=100 / clip)"
            ),
        ),
        "random-sample": PreprocessingMethod(
            type="random-sample",
            label="随机采样",
            description=(
                "从数据集中按指定比例随机抽取子集，用于快速验证流程或缩小实验规模。"
                "采样在数据集拆分之前执行，可显著缩短迭代周期；比例建议不低于 10%。"
                "当前版本可直接使用。"
            ),
            locked=False,
            implemented=True,
            default_params={"ratio": 0.5},
            training_code=(
                "import random\n"
                "ratio = params.get('ratio', 0.5)\n"
                "n = max(1, int(len(image_ids) * ratio))\n"
                "image_ids = random.sample(image_ids, min(n, len(image_ids)))"
            ),
        ),
        "tile": PreprocessingMethod(
            type="tile",
            label="切片",
            description=(
                "将高分辨率大图按固定尺寸与重叠率切分为多个小块，分别参与训练。"
                "适合卫星遥感、显微成像等小目标密集场景，可显著提升小目标召回率。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={"tile_size": 512, "overlap": 0.2},
            training_code=(
                "# 升级功能：滑动窗口切片\n"
                "tile_size = params.get('tile_size', 512)\n"
                "overlap = params.get('overlap', 0.2)\n"
                "stride = int(tile_size * (1 - overlap))\n"
                "tiles = slide_window_crop(img, tile_size, stride)"
            ),
        ),
        "isolate": PreprocessingMethod(
            type="isolate",
            label="目标隔离",
            description=(
                "根据标注框裁剪出目标区域并保留一定 padding，去除大量背景噪声。"
                "适合分类任务或目标尺寸差异极大的检测场景，使模型聚焦目标本身。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={"padding": 0.1},
            training_code=(
                "padding = params.get('padding', 0.1)\n"
                "crops = [crop_bbox_with_padding(img, ann, padding) for ann in annotations]"
            ),
        ),
        "static-crop": PreprocessingMethod(
            type="static-crop",
            label="静态裁剪",
            description=(
                "按固定的 (x, y, width, height) 区域裁剪所有图片，去除固定位置的无关区域。"
                "适用于固定机位、 Region of Interest 明确的产线视觉场景。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={"x": 0, "y": 0, "width": 512, "height": 512},
            training_code=(
                "box = (params['x'], params['y'],\n"
                "       params['x'] + params['width'], params['y'] + params['height'])\n"
                "img = img.crop(box)"
            ),
        ),
        "dynamic-crop": PreprocessingMethod(
            type="dynamic-crop",
            label="动态裁剪",
            description=(
                "根据每张图片的标注并集自动计算最小外接区域并裁剪，最大化有效像素利用率。"
                "相比静态裁剪更灵活，适合目标位置变化较大的数据集。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={"padding": 0.05},
            training_code=(
                "padding = params.get('padding', 0.05)\n"
                "box = union_bbox(annotations, img.size, padding)\n"
                "img = img.crop(box)"
            ),
        ),
        "remap": PreprocessingMethod(
            type="remap",
            label="修改类别",
            description=(
                "按映射表合并、拆分或重命名标注类别，便于统一标签体系或减少类别数量。"
                "在导出训练集前执行，不会影响原始标注数据。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={"mapping": {}},
            training_code=(
                "mapping = params.get('mapping', {})\n"
                "annotations = [{**a, 'class': mapping.get(a['class'], a['class'])}\n"
                "               for a in annotations]"
            ),
        ),
        "filter-null": PreprocessingMethod(
            type="filter-null",
            label="过滤空标注",
            description=(
                "移除没有任何标注框或标注为空字符串的图片，保证训练集每条样本均有有效标签。"
                "对检测与分割任务尤为重要，可避免空样本拉低训练效率。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={},
            training_code=(
                "dataset = [s for s in dataset if len(s['annotations']) > 0]"
            ),
        ),
        "filter-tags": PreprocessingMethod(
            type="filter-tags",
            label="按标签过滤",
            description=(
                "按图片元数据标签进行包含或排除过滤，只保留符合业务条件的样本。"
                "适合多产线、多批次混合数据集的场景化训练。"
                "需升级至专业版后可用；训练管线代码已预留。"
            ),
            locked=True,
            implemented=False,
            default_params={"tags": [], "mode": "include"},
            training_code=(
                "tags, mode = params.get('tags', []), params.get('mode', 'include')\n"
                "if mode == 'include':\n"
                "    dataset = [s for s in dataset if set(tags) & set(s.get('tags', []))]\n"
                "else:\n"
                "    dataset = [s for s in dataset if not set(tags) & set(s.get('tags', []))]"
            ),
        ),
    }

    VALID_RESIZE_STRATEGIES = frozenset({"stretch", "fit", "fill"})
    VALID_CONTRAST_METHODS = frozenset({"clahe", "histeq"})

    @classmethod
    def all_types(cls) -> frozenset[str]:
        return frozenset(cls._METHODS.keys())

    @classmethod
    def get(cls, step_type: str) -> PreprocessingMethod | None:
        return cls._METHODS.get(step_type)

    @classmethod
    def list_methods(cls) -> list[PreprocessingMethod]:
        return list(cls._METHODS.values())

    @classmethod
    def validate_steps(cls, steps: list[dict[str, Any]]) -> list[str]:
        """校验预处理步骤列表，返回错误信息列表（空 = 合法）。"""
        errors: list[str] = []
        for i, step in enumerate(steps):
            step_type = step.get("type")
            if not step_type:
                errors.append(f"步骤 {i}: 缺少 type 字段")
                continue
            method = cls.get(str(step_type))
            if method is None:
                errors.append(f"步骤 {i}: 未知的预处理类型 '{step_type}'")
                continue
            if method.locked:
                errors.append(
                    f"步骤 {i}: '{method.label}' 需升级后可用，当前版本无法提交"
                )
                continue
            if step_type == "resize":
                w = step.get("width", 512)
                h = step.get("height", 512)
                strategy = step.get("strategy", "stretch")
                if not (32 <= w <= 4096) or not (32 <= h <= 4096):
                    errors.append(f"步骤 {i}: resize 尺寸超出范围 [32, 4096]")
                if strategy not in cls.VALID_RESIZE_STRATEGIES:
                    errors.append(f"步骤 {i}: 未知的缩放策略 '{strategy}'")
            if step_type == "contrast":
                method_name = step.get("method", "clahe")
                if method_name not in cls.VALID_CONTRAST_METHODS:
                    errors.append(f"步骤 {i}: 未知的对比度方法 '{method_name}'")
            if step_type == "random-sample":
                ratio = step.get("ratio", 0.5)
                if not (0.01 <= ratio <= 1.0):
                    errors.append(
                        f"步骤 {i}: random-sample 比例超出范围 [0.01, 1.0]"
                    )
        return errors

    @classmethod
    def build_training_pipeline(cls, steps: list[dict[str, Any]]) -> str:
        """根据步骤列表生成可嵌入训练脚本的预处理管线代码。"""
        lines = [
            "# Auto-generated preprocessing pipeline",
            "from PIL import Image, ImageOps",
            "",
            "def apply_preprocessing(img, annotations=None, params=None):",
            "    params = params or {}",
        ]
        for step in steps:
            method = cls.get(str(step.get("type", "")))
            if not method or not method.training_code:
                continue
            lines.append(f"    # {method.label}")
            for code_line in method.training_code.splitlines():
                lines.append(f"    {code_line}")
        lines.append("    return img, annotations")
        return "\n".join(lines)
