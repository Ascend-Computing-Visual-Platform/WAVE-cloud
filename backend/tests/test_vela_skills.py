from __future__ import annotations

from pathlib import Path

import pytest

from app.vela.llm import VelaLlmError
from app.vela.runtime import WaveAgentRuntime, _general_chat_messages
from app.vela.skills import SkillRegistry, SkillRegistryError


def test_registry_scans_single_repo_source_without_loading_body() -> None:
    registry = SkillRegistry()
    metadata = registry.scan()
    assert {item.name for item in metadata} == {
        "wave-build-workflow",
        "wave-project-overview",
        "wave-dataset-audit",
        "wave-train-yolo",
        "wave-monitor-training",
        "wave-publish-onnx",
    }
    assert all("TODO" not in item.description for item in metadata)
    assert not hasattr(metadata[0], "body")


def test_registry_scan_never_reads_skill_body(monkeypatch) -> None:
    original = Path.read_text

    def reject_full_skill_read(path: Path, *args, **kwargs):
        if path.name == "SKILL.md":
            raise AssertionError("scan must not load full Skill bodies")
        return original(path, *args, **kwargs)

    monkeypatch.setattr(Path, "read_text", reject_full_skill_read)
    assert len(SkillRegistry().scan()) == 6


def test_explicit_skill_selection_and_progressive_load() -> None:
    registry = SkillRegistry()
    selected, degraded = registry.select(
        "Please use $wave-dataset-audit on the current dataset."
    )
    assert selected is not None
    assert selected.name == "wave-dataset-audit"
    assert degraded is False

    loaded = registry.load(
        selected.name,
        available_tools={"dataset_audit"},
    )
    assert "Never infer" in loaded.body
    assert "checks.md" in loaded.references


@pytest.mark.parametrize(
    "name",
    [
        "wave-build-workflow",
        "wave-project-overview",
        "wave-dataset-audit",
        "wave-train-yolo",
        "wave-monitor-training",
        "wave-publish-onnx",
    ],
)
def test_every_skill_can_be_explicitly_selected(name: str) -> None:
    selected, degraded = SkillRegistry().select(f"Please run ${name}.")
    assert selected is not None
    assert selected.name == name
    assert degraded is False


@pytest.mark.parametrize(
    ("prompt", "expected"),
    [
        ("帮我构建车辆停留时长工作流", "wave-build-workflow"),
        ("分析当前项目状态并告诉我下一步", "wave-project-overview"),
        ("检查类别分布和标注质量", "wave-dataset-audit"),
        ("Use ModelArts to train YOLO", "wave-train-yolo"),
        ("显示训练进度和日志", "wave-monitor-training"),
        ("把这个 ONNX 模型发布为推理服务", "wave-publish-onnx"),
    ],
)
def test_deterministic_fallback_is_bilingual(prompt: str, expected: str) -> None:
    selected, degraded = SkillRegistry().select(prompt)
    assert selected is not None
    assert selected.name == expected
    assert degraded is True


def test_llm_selection_uses_descriptions() -> None:
    observed: list[str] = []

    def selector(prompt, metadata):
        observed.extend(item.description for item in metadata)
        return "wave-monitor-training"

    selected, degraded = SkillRegistry().select(
        "What is happening?", llm_selector=selector
    )
    assert selected is not None
    assert selected.name == "wave-monitor-training"
    assert degraded is False
    assert any("training" in description.casefold() for description in observed)


def test_registry_does_not_silently_swallow_selector_errors() -> None:
    def broken_selector(_prompt, _metadata):
        raise RuntimeError("selector failed")

    with pytest.raises(RuntimeError, match="selector failed"):
        SkillRegistry().select("当前项目状态", llm_selector=broken_selector)


def test_runtime_logs_and_reports_redacted_llm_fallback(caplog) -> None:
    class BrokenLlm:
        def select_skill(self, _prompt, _metadata):
            raise VelaLlmError("Bearer super-secret-token")

    runtime = WaveAgentRuntime(llm_client=BrokenLlm())
    with caplog.at_level("WARNING", logger="app.vela.runtime"):
        selected, degraded, reason = runtime._select("分析当前项目状态和下一步")

    assert selected is not None
    assert selected.name == "wave-project-overview"
    assert degraded is True
    assert reason is not None and "Bearer [redacted]" in reason
    assert "super-secret-token" not in caplog.text


def test_runtime_includes_selected_skill_references_in_llm_prompt() -> None:
    class CapturingLlm:
        messages = None

        def complete(self, messages, **_kwargs):
            self.messages = messages
            return "rendered"

    client = CapturingLlm()
    runtime = WaveAgentRuntime(llm_client=client)
    skill = SkillRegistry().load(
        "wave-project-overview",
        available_tools={"project_overview"},
    )
    rendered = runtime._render(
        skill,
        "summarize",
        {
            "project": {"name": "Vision"},
            "datasets": [],
            "versions": [],
            "training_jobs": [],
            "models": [],
            "deployments": [],
            "missing_steps": [],
        },
        False,
    )

    assert rendered == "rendered"
    assert client.messages is not None
    system_prompt = client.messages[0]["content"]
    assert "Reference: capability-boundaries.md" in system_prompt
    assert "`simulation`" in system_prompt


def test_general_chat_uses_redacted_bounded_history_and_no_skill_language() -> None:
    messages = _general_chat_messages(
        [
            {"role": "user", "content": "我的 token 是 wave_pat_do-not-leak"},
            {"role": "assistant", "content": "我会保护凭据。"},
            {"role": "user", "content": "你好"},
        ],
        "你好",
    )

    assert messages[0]["role"] == "system"
    assert "do not require the user to type a Skill name" in messages[0]["content"]
    assert messages[-1] == {"role": "user", "content": "你好"}
    assert "do-not-leak" not in str(messages)
    assert "wave_pat_[redacted]" in str(messages)


def test_general_chat_calls_llm_without_tools_or_skill_prompt() -> None:
    class ConversationalLlm:
        messages = None

        def complete(self, messages, **_kwargs):
            self.messages = messages
            return "你好，我是更自然的 WAVE Agent。"

    client = ConversationalLlm()
    runtime = WaveAgentRuntime(llm_client=client)
    reply, degraded, reason = runtime._general_chat(
        "你好",
        [{"role": "user", "content": "你好"}],
        None,
    )

    assert reply == "你好，我是更自然的 WAVE Agent。"
    assert degraded is False
    assert reason is None
    assert client.messages is not None
    assert "$wave-" not in str(client.messages)


def test_unrelated_or_ambiguous_prompt_does_not_trigger() -> None:
    selected, degraded = SkillRegistry().select("帮我写一首关于海浪的诗")
    assert selected is None
    assert degraded is True


@pytest.mark.parametrize(
    ("excluded", "prompt", "selected_name"),
    [
        ("wave-build-workflow", "检查标注质量和类别分布", "wave-dataset-audit"),
        ("wave-project-overview", "检查标注质量和类别分布", "wave-dataset-audit"),
        ("wave-dataset-audit", "开始训练 YOLO", "wave-train-yolo"),
        ("wave-train-yolo", "显示训练进度和日志", "wave-monitor-training"),
        ("wave-monitor-training", "发布 ONNX 推理服务", "wave-publish-onnx"),
        ("wave-publish-onnx", "分析当前项目状态和下一步", "wave-project-overview"),
    ],
)
def test_each_skill_has_a_negative_routing_case(
    excluded: str, prompt: str, selected_name: str
) -> None:
    selected, _ = SkillRegistry().select(prompt)
    assert selected is not None
    assert selected.name == selected_name
    assert selected.name != excluded


@pytest.mark.parametrize(
    "name",
    [
        "wave-build-workflow",
        "wave-project-overview",
        "wave-dataset-audit",
        "wave-train-yolo",
        "wave-monitor-training",
        "wave-publish-onnx",
    ],
)
def test_every_skill_defines_context_stop_and_success_contract(name: str) -> None:
    loaded = SkillRegistry().load(
        name,
        available_tools={
            "workflow_create",
            "project_overview",
            "dataset_audit",
            "training_prepare",
            "proposals_get",
            "training_status",
            "training_logs",
            "models_get",
            "deployment_prepare",
            "deployment_status",
        },
    )
    assert "## Required context" in loaded.body
    assert "## Stop and ask" in loaded.body
    assert "## Success criteria" in loaded.body


def test_missing_tool_dependency_is_explicit() -> None:
    registry = SkillRegistry()
    with pytest.raises(SkillRegistryError, match="依赖的工具不可用"):
        registry.load("wave-train-yolo", available_tools={"training_prepare"})


def test_invalid_or_missing_skill_is_explicit(tmp_path: Path) -> None:
    bad = tmp_path / "bad"
    bad.mkdir()
    (bad / "SKILL.md").write_text("no frontmatter", encoding="utf-8")
    with pytest.raises(SkillRegistryError, match="frontmatter"):
        SkillRegistry(tmp_path).scan()

    with pytest.raises(SkillRegistryError, match="未知 WAVE Skill"):
        SkillRegistry().load("wave-does-not-exist")
