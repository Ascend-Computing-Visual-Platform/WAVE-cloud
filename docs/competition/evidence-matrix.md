# 评分证据矩阵

目标不是堆功能，而是让每个评分点都有“可见、可复核、可定位”的证据。比赛材料中的数字和状态必须能回到代码、测试、真实平台记录或设备录像。

## 完整性（50 分）

| 评分要点 | WAVE 证据 | PPT/演示重点 | 当前缺口 |
|---|---|---|---|
| 清晰复杂工程场景 | 视觉 AI 工程跨数据、训练、云算力、服务、移动端、边缘设备，存在配置碎片、复现困难和隐私边界冲突 | 用“一条模型生命周期跨多个执行域”说明软件工程复杂度，而非只讲模型精度 | 无 |
| 需求分析与 AI 原生设计 | Cloud/Client/App/Edge 产品族，共享 Dataset/Version/TaskSpec/Model/Workflow 语义 | 架构图 + 执行边界表 | CodeArts 真实需求分解记录需补 |
| CodeArts 全流程 | 最终 release hardening 应在 CodeArts 完成并留档 | 单独一页：需求→Codebase→代码→单测→调试→部署 | **P0：不能用 WAVE Agent 代替** |
| 技术架构与关键决策 | React/FastAPI、SQL/OBS、Training Agent、Provider registry、AgentToolGateway、local-only enforcement | 架构 + “为什么不用任意 Shell Agent” | 无 |
| 可运行产品 | 公网 WAVE-cloud；WAVE-client；signed WAVE-app；真实训练/ONNX/云 Provider | 现场演示只选一条稳定主链 | 公网 DB 当前阻塞 |
| 测试与质量 | cloud 663/3、client 662/3；两个 Web 前端 249 tests；App release gate/signature | 用测试报告截图/表格，不展示长日志 | 最终 release commit 后再跑一次 |
| 可复现源码 | tracked source + lockfile +配置说明+ clean export 脚本 | 展示源码结构与一键检查 | source export/secret scan 门禁待固化 |

## 创新性（25 分）

| 创新点 | 可证明内容 | 避免的夸大 |
|---|---|---|
| 一套工程语义覆盖 Cloud/Local/Mobile/Edge | 同一项目生命周期在不同隐私和计算边界执行 | 不说所有 Edition 功能完全相同 |
| 受控 Agent/MCP | 6 Skills、16 fixed tools、scope/tier、proposal、人工批准、幂等、审计 | 不说可任意自动操作主机 |
| 华为生态组合 | Huawei Cloud 公网部署、ModelArts、OBS、HarmonyOS、Ascend 310、CodeArts 开发过程 | 不把 Adapter/POC 写成生产闭环 |
| 跨学科视觉任务 | detect/segment/classify 五案真实平台训练 | 不以案例数量替代工程质量 |
| 本地隐私版 | 后端 local-only policy 强制禁止云能力，训练数据不离开本机 | 不把前端隐藏按钮当作安全措施 |

## 真实性（25 分）

| 真实性要点 | 当前证据 | 推荐展示 |
|---|---|---|
| 真实业务/工程数据 | RF、Kvasir、MOT17、腐蚀、WM811K、反无人机等 | 主案例优先 RF，来源和许可清晰标注 |
| 真实训练 | 五案经平台 Training Agent 运行并形成 metrics/artifact | 任务详情 + 日志 + 指标 + best.pt/best.onnx |
| 真实云环境 | ModelArts/OBS、AutoDL 真实闭环；WAVE-cloud 公网运行在华为云环境 | Provider Job ID/状态、OBS artifact、域名 |
| 真实应用 | ONNX Runtime 图片推理；HarmonyOS 相机链；Ascend POC | 固定输入→真实输出→bbox/分类结果 |
| 可追溯性 | Dataset Version、TrainingJob、Artifact、Model、commit/test | 用同一案例串成 traceability chain |

## 推荐答辩主链

```text
真实 RF 数据集
  → WAVE Dataset / Version
  → TaskSpec
  → TrainingJob
  → Training Agent 或 ModelArts
  → 日志 / metrics / artifact
  → best.onnx
  → WAVE ONNX Service
  → 固定真实输入
  → 检测结果 / Workflow 业务输出
```

这条链完成后，应作为 PPT 和视频的第一主线。反无人机 + Ascend、HarmonyOS App、WAVE-client 作为第二层扩展能力展示，不与主链争夺演示时间。

## PPT 建议结构

1. 真实工程痛点与边界。
2. WAVE 产品族与统一语义。
3. 系统架构和关键技术决策。
4. CodeArts AI 原生开发全过程证据。
5. RF 旗舰真实闭环。
6. ModelArts/OBS 与 ONNX Serving。
7. WAVE-client 本地隐私版。
8. HarmonyOS WAVE-app。
9. Ascend 310 边缘 POC。
10. 测试、质量、安全和复现。
11. 五个跨学科案例与扩展性。
12. 价值、边界和下一步。

附录再放完整测试、API、Provider 记录、许可证和已知限制。不要把关键真实性证据全部藏到附录。
