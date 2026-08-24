# Competition Release Status

更新时间：2026-08-24。

本页是比赛收口状态，不替代日常产品进度。状态必须由当前代码、自动化测试、公开环境或真实产物支持。

## WAVE-cloud

release 分支：`release/competition-hardening-20260824`，代码 hardening 基线 `57de6f1a`，基于 `origin/dev@a63b527d`；本页证据记录提交位于该分支后续 commit。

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

- release 基线：`origin/main@b617e30`，release 分支 `release/competition-hardening-20260824@12647fd7`；不使用历史含 runtime artifact 的本地 feature commit。该分支已推送至远端并与本地 HEAD 一致。
- 2026-08-24 后端全量：`662 passed, 3 skipped`；pytest 已显式隔离根目录 runtime `.env`，启动 Client 后重跑仍保持全绿。
- 2026-08-24 前端：ESLint 通过，52 files / 249 tests 通过，Client Edition production build 通过。
- Docker Desktop 真实启动后，`启动WAVE-client.ps1` 与 `验证WAVE-client.ps1` 已通过：`edition=client`、`local_only=true`、SQLite、本地对象存储、API internal network、Web 仅 `127.0.0.1:5273`、Training Agent 在线，OBS/云算力/远程部署/OAuth 等入口 fail-closed。
- 运行时验证发现并修复 `model.pretrained=false` 未被 Training Agent 使用的问题；现在检测模型可映射到本地 YAML 架构从头训练，不要求 `.pt` 预训练权重缓存。该行为有单测覆盖并同步至 WAVE-cloud。
- `scripts/smoke-wave-client-runtime.ps1` 已实际通过一次完整本地闭环：一次性本地账号 → 数据集/2 张图片 → 标注 → `local_gpu_agent` → 1 epoch → `succeeded` → 12 个 artifacts，其中 1 个 ONNX，并成功回写 `output_model_id`。该 smoke 使用 NVIDIA GeForce RTX 4050 Laptop GPU，凭据仅存在内存且未输出。

## WAVE-app

- release 分支：`release/competition-hardening-20260824@a6e9bd1`。
- HarmonyOS 原生工程；release API 固定为 `https://wave-acvp-cloud.site/api/v1`，禁止自定义地址、Mock grant UI 和内部诊断。
- 2026-08-24 当前源码完成 CodeLinter、Hvigor unit tests、`assembleApp` 和密码学签名验证。
- 当前 signed APP：`WAVE-app-default-signed.app`，797,236 bytes，SHA-256 `212DC38D868F92B1610EA36526EA7CFA7BBB42FFC6EE918B7C549ABB7846CF4B`，`SIGNATURE_VERIFIED=True`。
- tracked `build-profile.json5` 不保存签名材料；私有 signing config 仅位于 Git ignored 本地文件，构建时临时注入并在 `finally` 中恢复 tracked profile。
- 公网首页、隐私政策、用户协议、数据删除指南均经 HTTPS 返回 HTTP 200。
- 仍缺实体 HarmonyOS Phone 的 signed APP 安装、登录、项目/任务、Camera、云推理/bbox 最终录像证据。

## Tracked-only 源码导出

三个源码包均先对目标 Git commit 执行 release secret scan，再使用 `git archive` 导出；不包含 `.git`、ignored `.env`、Docker runtime 数据或本地 signing config。

| 仓库 | commit | source ZIP SHA-256 |
|---|---|---|
| WAVE-client | `12647fd7031d2e410c3d7ca1adcd980a4a1e76fe` | `64DAE3626FCB9464FDE65CF89D4BCE0936E8903C5B42DB5FE3F6366FEB623F10` |
| WAVE-app | `a6e9bd11dee8d9d2a1157feb48686ced8b00f6a9` | `CC567BF8C2C8B978113BC617CBA0DF5618614A9B9D6504D1B3B32C7569B2AF20` |

WAVE-cloud 的最终 tracked-only ZIP 应在本页最后一次提交后重新生成，以避免文档 commit 改变源码包 commit/SHA。

## 提交前 P0

1. 恢复公网数据库链路并重测 `/health`、登录、项目、上传、训练/模型展示等演示路径。
2. 实际使用 CodeArts 完成最后一轮 release hardening，并保存需求/问答/代码生成或修改/单测/调试/部署证据。
3. 将三个仓库已形成的 release commits 推送远端并在最终验收后冻结 tag；PPT、视频、源码和线上版本必须能对应。
4. 对三个最终源码 commit 执行 secret scan 并生成 tracked-only ZIP，禁止 `.env`、数据库、用户数据、模型大文件、签名材料、私钥和运行日志进入源码包。
5. WAVE-client 1-epoch artifact smoke 已完成；仍需完成 WAVE-app 真机验收。

除上述 P0 外，不再为了“功能数量”增加高风险新模块。
