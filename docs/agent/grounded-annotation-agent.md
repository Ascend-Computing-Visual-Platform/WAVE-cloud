# Grounded Annotation Agent

## 目标与根/子图边界

Grounded Annotation Agent 是 `/copilot` 内的 annotation 子图，不是 `backend/app/agent/` 的 legacy Agent。根图负责
session、普通 Copilot intent 与 checkpoint；annotation intent 才进入受 `MAX_ANNOTATION_STEPS` 限制的子图。所有 scope
都由当前认证用户通过 ORM 重新解析，浏览器提供的 workspace/project/dataset/batch/image 仅是 hint。

## Context capsule 与 Mission

服务器构建 serialisable capsule：identity、resolved scope、用户目标、真实 image/progress、label schema/template、
editor route/dirty 和 capability allowlist。它不会携带 API key、provider headers、storage key 或未授权资源。

Mission 是服务端 reducer 的事实视图：goal、scope、label schema、固定顺序 readiness checks、progress、blockers、
current/next step 和 verification evidence。模型只能提供说明文字，不能覆盖 scope、进度或 verification verdict。
因此 outcome evaluation 断言 Mission 与 ORM 最终值，而不依赖回答措辞。

## Action、审批与 SSE

Planner 只返回严格 `AnnotationPlan` JSON；malformed、越权、未知字段或禁用 `save_annotation` proposal 会变为 no-op。
允许的写 action 先以 pending approval 持久化；用户可编辑参数、批准或拒绝。apply 前重新校验授权与 dirty editor，
apply 后 verification 再读 ORM，verification 失败时 Mission 必须为 `blocked`。

常见 SSE/turn events：

- `context`：已解析 scope；
- `mission`：readiness 或最终 Mission；
- `action_proposed` / `approval_required` / `clarification_required`：需要用户决定；
- `action_result`：apply outcome；
- `verification`：独立 expected/actual/evidence verdict；
- `navigation`、`error`、`done`：安全导航、可恢复错误和 turn 边界。

## 持久化与 session continuity

Copilot session、messages、pending action 与 annotation state 由后端持久化。annotation 页读取并回写同一个
`session` query；builder 的 `batch` 与 workspace/group/filter 等 query 合并保留。compact assistant 和完整会话共用
transport、审批和 session，不创建第二个 SSE client 或浏览器 session storage。

## Provider 配置、probe 与 fallback

将 `.env.example` 复制到被 gitignore 的根 `.env`。custom provider 需要 `OPENAI_API_KEY`、经过实际探测确认的
`OPENAI_BASE_URL`、精确 `COPILOT_MODEL`、`COPILOT_ENABLED=true` 和 `COPILOT_REQUIRE_APPROVAL=true`。不得以
`VITE_*` 暴露 secret。

运行 `backend/.venv/bin/python backend/scripts/probe_copilot_provider.py`。它只尝试配置基址与其 `/v1` 规范化变体的
`/models` endpoint，只打印包含 `deepseek` 的可打印 model ID，且错误仅显示 HTTP code 或安全类别。可在选定 ID 后
加 `--verify-model <id>` 使用既有严格 connection helper。live smoke 需显式设置
`RUN_LIVE_COPILOT_TESTS=1`，只请求一条 no-tool、只读的 annotation guidance，不创建或批准写入。

provider 未配置或不可用时，planner 使用 deterministic readiness fallback：返回 blockers/next step，零工具执行、零写入。

## 安全帽检测演示

1. 从 `/home` 输入“我要做安全帽检测”，进入 `/copilot` 并选择真实项目/数据集。
2. 核对 Mission 中的 image count、labels、template、batch 和 progress；缺失项按 readiness blocker 补齐。
3. 对 label/template 或 batch proposal 编辑后批准，依次观察 approval、`action_result` 与 `verification`；拒绝后继续
   同一 LangGraph thread 并采用安全替代建议。
4. 在 annotation 页使用相同 `session` query，带 batch/image/dirty context 继续对话；保存 polygon 后刷新并确认几何
   由后端 hydration 与 Mission progress 共同反映。
5. 有未保存几何时，冲突写入保持 blocked，直至保存、丢弃或合并。

图像预标注在本演示中明确禁用，等待独立 capability test 通过后再设计可审计的 geometry action contract。
