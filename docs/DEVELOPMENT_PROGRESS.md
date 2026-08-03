# Grounded Annotation Copilot 开发进度

## 已验证

- 服务端 context capsule、Mission reducer、审批 action 与独立 verification 已有 deterministic tests。
- `backend/tests/agent_evals/` 的 trajectory eval 通过可注入 planner callable 评估最终 Mission 和 ORM outcome，
  不评估模型措辞，也不对网络库做 global patch。
- annotation 页面与 full Copilot 共享 session URL；同 ID URL 回写不会重置已加载 session。

## 运行边界

- custom provider discovery 必须运行 `backend/scripts/probe_copilot_provider.py`，并只采用其显示的精确 model ID。
- `RUN_LIVE_COPILOT_TESTS=1` 才会运行只读 live smoke；默认 CI/本地测试不会发 provider 请求。
- 图像预标注当前**禁用**。在独立 capability test 证明模型输入、几何 schema、权限和验证链路均安全前，不得启用。
