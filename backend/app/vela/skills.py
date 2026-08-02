"""Progressively disclosed registry for the repo-owned WAVE Skills."""

from __future__ import annotations

import re
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path

import yaml


class SkillRegistryError(RuntimeError):
    pass


@dataclass(frozen=True)
class SkillMetadata:
    name: str
    description: str
    path: Path


@dataclass(frozen=True)
class LoadedSkill:
    metadata: SkillMetadata
    body: str
    references: dict[str, str]


_NAME_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_EXPLICIT_RE = re.compile(r"(?<![\w-])\$([a-z0-9]+(?:-[a-z0-9]+)*)\b")

_FALLBACK_TERMS: dict[str, tuple[str, ...]] = {
    "wave-build-workflow": (
        "build workflow",
        "create workflow",
        "workflow diagram",
        "vision workflow",
        "构建工作流",
        "创建工作流",
        "工作流",
        "流程图",
        "停留时长",
        "车辆跟踪",
        "视觉任务",
    ),
    "wave-project-overview": (
        "project overview",
        "project status",
        "current project",
        "next step",
        "项目概况",
        "项目状态",
        "当前项目",
        "下一步",
        "训练任务和模型",
    ),
    "wave-dataset-audit": (
        "dataset audit",
        "dataset quality",
        "class imbalance",
        "annotation quality",
        "数据集检查",
        "数据质量",
        "标注质量",
        "类别分布",
        "数据划分",
    ),
    "wave-train-yolo": (
        "train yolo",
        "start training",
        "modelarts",
        "autodl",
        "训练 yolo",
        "训练yolo",
        "创建训练",
        "开始训练",
    ),
    "wave-monitor-training": (
        "training status",
        "training progress",
        "training logs",
        "job status",
        "训练进度",
        "任务状态",
        "训练日志",
        "gpu",
    ),
    "wave-publish-onnx": (
        "publish onnx",
        "deploy onnx",
        "inference endpoint",
        "onnx service",
        "onnx 部署",
        "onnx部署",
        "模型发布",
        "推理服务",
    ),
}


def default_skills_root() -> Path:
    return Path(__file__).resolve().parents[3] / "plugins" / "wave-agent" / "skills"


def _split_frontmatter(raw: str, path: Path) -> tuple[dict, str]:
    lines = raw.splitlines()
    if not lines or lines[0].strip() != "---":
        raise SkillRegistryError(f"Skill 缺少 YAML frontmatter：{path}")
    try:
        end = next(
            index for index in range(1, len(lines)) if lines[index].strip() == "---"
        )
    except StopIteration as exc:
        raise SkillRegistryError(f"Skill frontmatter 未闭合：{path}") from exc
    try:
        metadata = yaml.safe_load("\n".join(lines[1:end])) or {}
    except yaml.YAMLError as exc:
        raise SkillRegistryError(f"Skill frontmatter 格式错误：{path}: {exc}") from exc
    if not isinstance(metadata, dict):
        raise SkillRegistryError(f"Skill frontmatter 必须是对象：{path}")
    return metadata, "\n".join(lines[end + 1 :]).strip()


def _read_frontmatter(path: Path) -> dict:
    """Read only the leading YAML block without loading the Skill body."""

    lines: list[str] = []
    with path.open("r", encoding="utf-8") as handle:
        first = handle.readline()
        if first.strip() != "---":
            raise SkillRegistryError(f"Skill 缺少 YAML frontmatter：{path}")
        for line in handle:
            if line.strip() == "---":
                break
            lines.append(line.rstrip("\r\n"))
        else:
            raise SkillRegistryError(f"Skill frontmatter 未闭合：{path}")
    try:
        metadata = yaml.safe_load("\n".join(lines)) or {}
    except yaml.YAMLError as exc:
        raise SkillRegistryError(f"Skill frontmatter 格式错误：{path}: {exc}") from exc
    if not isinstance(metadata, dict):
        raise SkillRegistryError(f"Skill frontmatter 必须是对象：{path}")
    return metadata


class SkillRegistry:
    """Index name/description first; read body/references only on selection."""

    def __init__(
        self,
        root: Path | str | None = None,
        *,
        required_tools: dict[str, set[str]] | None = None,
    ) -> None:
        self.root = Path(root) if root is not None else default_skills_root()
        self.required_tools = required_tools or {
            "wave-build-workflow": {"workflow_create"},
            "wave-project-overview": {"project_overview"},
            "wave-dataset-audit": {"dataset_audit"},
            "wave-train-yolo": {"training_prepare", "proposals_get"},
            "wave-monitor-training": {"training_status", "training_logs"},
            "wave-publish-onnx": {
                "models_get",
                "deployment_prepare",
                "deployment_status",
            },
        }
        self._index: dict[str, SkillMetadata] = {}

    def scan(self) -> list[SkillMetadata]:
        if not self.root.is_dir():
            raise SkillRegistryError(f"WAVE Skills 目录不存在：{self.root}")
        found: dict[str, SkillMetadata] = {}
        for skill_file in sorted(self.root.glob("*/SKILL.md")):
            frontmatter = _read_frontmatter(skill_file)
            name = frontmatter.get("name")
            description = frontmatter.get("description")
            if not isinstance(name, str) or not _NAME_RE.fullmatch(name):
                raise SkillRegistryError(f"Skill name 无效：{skill_file}")
            if skill_file.parent.name != name:
                raise SkillRegistryError(
                    f"Skill 目录名与 name 不一致：{skill_file.parent.name} != {name}"
                )
            if not isinstance(description, str) or not description.strip():
                raise SkillRegistryError(f"Skill description 为空：{skill_file}")
            if name in found:
                raise SkillRegistryError(f"Skill name 重复：{name}")
            found[name] = SkillMetadata(name, description.strip(), skill_file)
        if not found:
            raise SkillRegistryError(f"未发现 WAVE Skills：{self.root}")
        self._index = found
        return list(found.values())

    @property
    def metadata(self) -> list[SkillMetadata]:
        if not self._index:
            return self.scan()
        return list(self._index.values())

    def get_metadata(self, name: str) -> SkillMetadata:
        if not self._index:
            self.scan()
        try:
            return self._index[name]
        except KeyError as exc:
            raise SkillRegistryError(f"未知 WAVE Skill：{name}") from exc

    def load(
        self, name: str, *, available_tools: Iterable[str] | None = None
    ) -> LoadedSkill:
        meta = self.get_metadata(name)
        if available_tools is not None:
            missing = self.required_tools.get(name, set()).difference(available_tools)
            if missing:
                raise SkillRegistryError(
                    f"Skill {name} 依赖的工具不可用：{', '.join(sorted(missing))}"
                )
        raw = meta.path.read_text(encoding="utf-8")
        _, body = _split_frontmatter(raw, meta.path)
        if not body:
            raise SkillRegistryError(f"Skill 正文为空：{name}")
        references: dict[str, str] = {}
        ref_dir = meta.path.parent / "references"
        if ref_dir.is_dir():
            for ref in sorted(ref_dir.glob("*.md")):
                references[ref.name] = ref.read_text(encoding="utf-8")
        return LoadedSkill(meta, body, references)

    def select_explicit(self, prompt: str) -> SkillMetadata | None:
        match = _EXPLICIT_RE.search(prompt)
        if not match:
            return None
        return self.get_metadata(match.group(1))

    def select_fallback(self, prompt: str) -> SkillMetadata | None:
        normalized = prompt.casefold()
        scored: list[tuple[int, str]] = []
        for name in self._index or {m.name: m for m in self.metadata}:
            score = sum(
                1 for term in _FALLBACK_TERMS.get(name, ()) if term in normalized
            )
            if score:
                scored.append((score, name))
        if not scored:
            return None
        scored.sort(key=lambda item: (-item[0], item[1]))
        if len(scored) > 1 and scored[0][0] == scored[1][0]:
            return None
        return self.get_metadata(scored[0][1])

    def select(
        self,
        prompt: str,
        *,
        llm_selector: Callable[[str, list[SkillMetadata]], str | None] | None = None,
    ) -> tuple[SkillMetadata | None, bool]:
        """Return (skill, degraded_mode). Explicit selection always wins."""

        explicit = self.select_explicit(prompt)
        if explicit:
            return explicit, False
        if llm_selector is not None:
            selected = llm_selector(prompt, self.metadata)
            if selected:
                return self.get_metadata(selected), False
        return self.select_fallback(prompt), True
