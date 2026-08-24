# WAVE-client 本地安全边界

WAVE-client 通过多层约束保护本地数据：

1. 配置层将 Client Edition 强制转换为 SQLite、本地存储和本地算力模式，并清空云服务凭据。
2. API 中间件拒绝云算力、远程部署、OBS/OSS 依赖入口、外部 OAuth、在线 Agent 与公开工作流聊天。
3. TaskSpec、Pipeline 和 Job 路由仅接受本地算力 Provider。
4. 工作流 HTTP 步骤仅允许回环地址，Client 模式禁用任意 Python 步骤。
5. 数据 API 只连接 Docker `internal` 网络；网页入口仅绑定 `127.0.0.1`，且不挂载用户数据目录。
6. Training Agent 的 API 地址必须是回环地址，训练框架以离线变量运行。

这些限制属于后端执行策略，无法通过修改网页选项绕过。
