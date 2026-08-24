# Competition Release Status

更新时间：2026-08-24。

本页是比赛收口状态，不替代日常产品进度。状态必须由当前代码、自动化测试、公开环境或真实产物支持。

## WAVE-cloud

| 项目 | 状态 | 证据/边界 |
|---|---|---|
| Web/API 公网入口 | REAL | `https://wave-acvp-cloud.site/` 可访问，HTTPS/Nginx 正常；受保护 API 可返回鉴权结果 |
| WAVE Agent 控制面 | REAL/IMPLEMENTED | 公网 `/api/v1/agent/status` 返回 enabled，6 Skills、16 fixed tools；线上 LLM 当前是否配置必须以实时状态为准 |
| 后端自动化 | IMPLEMENTED | 2026-08-24 全量 `663 passed, 3 skipped` |
| 前端自动化 | IMPLEMENTED | ESLint 通过；52 files / 249 tests 通过；production build 通过 |
| 数据/标注/版本 | IMPLEMENTED | 项目、数据集、矩形框/多边形导入、版本、分析和导出主链存在 |
| 本地训练 | REAL | Training Agent 已通过平台运行 detect/segment/classify 多类真实训练 |
| AutoDL | REAL | 真实实例、训练、状态、artifact、释放最小闭环已有记录 |
| ModelArts + OBS | REAL | 真实 create/status/log/stop/artifact/BSS 证据已有记录 |
| PAI | NOT DELIVERED | Adapter 存在，无真实账号端到端验收 |
| ONNX Serving | REAL | 单机 CPU ONNX Runtime 真实图片推理、Key 生命周期和持久化闭环 |
| Ascend 310 | POC | 多模型/算法设备可行性验证，不宣称统一生产 Serving |
| 公网数据库依赖 | BLOCKED | 2026-08-24 `/health` 与登录 DB 路径出现超时；已在源码加入 driver-level connect timeout，生产数据库本身仍需运维恢复 |

## 五个跨学科平台训练案例

| 场景 | 训练结果 | 当前答辩定位 |
|---|---:|---|
| RF 频谱目标检测 | mAP50 0.934 | **旗舰 REAL 案例**；优先补 ONNX/Workflow 业务展示 |
| Kvasir-SEG | mAP50 0.995 | REAL 训练；严格遵守数据使用边界 |
| MOT17 detector | mAP50 0.561 | REAL detector 训练；跟踪为组合链，不写成端到端训练 task |
| 管道腐蚀实例分割 | mAP50 0.747 | REAL 训练；数据来源/许可需在材料中保守表述 |
| WM811K 分类 | val acc 0.754 | REAL 训练；provenance/lot 信息不完整部分必须标记 |

反无人机 + Ascend 是高价值边缘案例，但当前证据类型与上述五个“平台训练闭环”不同，答辩中单列为边缘部署工程 POC/扩展场景。

## WAVE-client

- 最终源码基线应从最新 clean `main` 生成，不使用历史含 runtime artifact 的本地 feature commit。
- 2026-08-24 后端全量：`662 passed, 3 skipped`。
- 2026-08-24 前端：52 files / 249 tests 通过，Client Edition production build 通过。
- local-only 策略在后端执行，在线 Agent/MCP、云算力、外部 OAuth 等能力不是仅靠前端隐藏。
- 最终 runtime smoke 仍需 Docker Desktop 可用后执行启动与 `验证WAVE-client.cmd`。

## WAVE-app

- HarmonyOS 原生工程；生产 API 配置指向 WAVE 公网域名的 release finalization 已在本地准备。
- 已有 signed APP，2026-08-24 再验证 `SIGNATURE_VERIFIED=True`。
- 当前源码签名材料必须保持在 Git 忽略的本地配置中，不得进入比赛源码包。
- 仍缺实体 HarmonyOS Phone 的 signed APP 安装、登录、项目/任务、Camera、云推理/bbox 最终录像证据。

## 提交前 P0

1. 恢复公网数据库链路并重测 `/health`、登录、项目、上传、训练/模型展示等演示路径。
2. 实际使用 CodeArts 完成最后一轮 release hardening，并保存需求/问答/代码生成或修改/单测/调试/部署证据。
3. 固化三个仓库的比赛 release commit/tag；PPT、视频、源码和线上版本必须能对应。
4. 对最终源码导出包执行 secret scan，禁止 `.env`、数据库、用户数据、模型大文件、签名材料、私钥和运行日志进入源码 ZIP。
5. 完成 WAVE-client runtime smoke 与 WAVE-app 真机验收。

除上述 P0 外，不再为了“功能数量”增加高风险新模块。
