# Grounded Annotation Copilot 架构补充

本文件补充 [architecture-overview.md](architecture-overview.md) 中 Copilot 的 annotation 边界；项目级完成状态仍以
`docs/project-progress.md` 为准。

`/copilot` 进入根 LangGraph。仅当 intent 与已认证的 annotation context 匹配时，根图进入
`backend/app/copilot/annotation/graph.py` 的有界 annotation 子图：scope → context capsule → readiness → planner →
policy → review → apply → verification → coach。根图不依赖实验性 `/api/agent`；该 legacy route 和
`/api/jobs/agent/*` 保留为独立兼容入口。

子图的模型输入是服务端生成的 context capsule，不是浏览器提供的 ID 事实。capsule 包含身份、授权 scope、任务、
数据与进度、schema/template、编辑器 dirty 状态及允许能力；不包含 provider key、存储 key 或任意原始对象内容。
所有 annotation write 都要求审批，且 action executor 在 apply 前再次检查当前授权、scope、参数与 dirty editor。
