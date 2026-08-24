# 第三方组件、模型与数据来源清单

本页用于比赛材料和最终源码包的合规核对，不构成法律意见。最终提交前必须以实际 lockfile、Python distribution metadata、数据集原始页面和模型来源为准，不能只按本文档记忆判断。

## 核心软件依赖

当前开发环境和 lockfile 已确认的主要许可族包括：

| 组件/族 | 当前用途 | 许可/处理要求 |
|---|---|---|
| React / React DOM / React Router | Web UI | MIT；保留版权/许可 notice |
| Axios / Zustand / i18next / Framer Motion / XYFlow | Web 状态、网络、交互 | 主要为 MIT；最终以 lockfile metadata 为准 |
| CodeMirror / Lezer | 工作流/代码编辑器 | MIT；直接 import 的包已显式列为直接依赖 |
| Vite / Vitest / TypeScript | 构建与测试 | MIT / Apache-2.0 等；开发依赖也应纳入自动生成 notice |
| Font Awesome Free | 图标 | 包含 MIT / OFL-1.1 / CC BY 4.0 多种许可；按官方分发要求保留 attribution/notice |
| Roboto | 字体 | OFL-1.1 |
| FastAPI / SQLAlchemy / Alembic | 后端/API/ORM | MIT |
| Starlette / HTTPX | ASGI/HTTP | BSD-3-Clause |
| ONNX Runtime | 模型推理 | MIT |
| Pillow | 图像处理 | HPND 类许可，保留 notice |
| Paramiko | SSH/远程操作 | LGPL 系；最终按实际版本 metadata 核对 |
| psycopg | PostgreSQL | LGPL 系；最终按实际版本核对 |
| Huawei OBS SDK | 对象存储 | Apache-2.0；保留 notice |
| Alibaba PAI SDK / OSS SDK | PAI Adapter | Apache-2.0 等；PAI 当前不作为已验收产品能力 |
| LangGraph / LangChain Core/OpenAI | Agent runtime | 主要为 MIT；最终按版本 metadata 核对 |

### 训练框架与模型权重

PyTorch、ONNX、Ultralytics/YOLO、预训练 checkpoint 的**软件许可和权重许可必须分开记录**。当前用于 Training Agent 的 Ultralytics 环境并不等于 WAVE 主后端 Python 环境，因此最终清单必须从实际训练环境读取版本和 license。

特别要求：

- 不把“开源 Python 包”自动等同于“其预训练权重可任意商用”。
- 如果最终源码 ZIP 不包含第三方大模型/视觉权重，只记录下载来源和复现步骤，不复制未确认许可的二进制文件。
- 若演示使用 `yolo11n.pt`、`*-seg.pt`、ResNet 等预训练权重，PPT/测试报告写清初始化来源和训练方式。

## Demo 数据集

| 场景 | 当前事实 | 最终材料口径 |
|---|---|---|
| RF 频谱 | 已形成平台真实训练闭环；本地资料记录原始数据来源和 CC BY 4.0 信息 | 旗舰案例；提交前再次核对原始页面、作者、版本、引用格式 |
| Kvasir-SEG | 公开医学图像数据，平台分割训练已完成 | 仅作研究/教育/工程演示；不得表述临床诊断效能，按原数据集许可/引用要求署名 |
| MOT17 | 公开多目标跟踪 benchmark，平台训练 detector 已完成 | 保留 benchmark 名称、来源、使用条款；tracking 结果与 detector 训练结果分开描述 |
| 管道腐蚀 | 本地材料存在样本数量与旧文档口径冲突，约 110 图 / 709 实例是当前审计值 | 在来源/许可未再次核实前，只作为工程演示数据，不宣称自有/可商用数据资产 |
| WM811K | 当前使用 902 张平衡 9 类子集，平台分类训练已完成 | 原始 lot/provenance 未完整保留，必须标注为 prepared subset；补原始来源后再强化真实性表述 |
| 反无人机 | 本地有大规模 image-label pairs 和已有模型/Ascend 工程证据 | 训练报告、原始来源和许可链未统一时，不把全部本地数据打入提交包，也不作超出证据的产权宣称 |

## 数据隐私

最终源码 ZIP 不包含：

- 用户上传原图、标注私有数据、SQLite/MySQL dump；
- 账号 token、OAuth state、PAT 明文、API Key；
- 训练日志中可能出现的本机路径/用户名/云资源临时签名 URL；
- WAVE-client 本地 runtime 数据目录；
- WAVE-app 签名材料和密码。

演示数据如需随包提供，应使用明确允许再分发的小型样例；无法确认再分发权时，只提供下载/准备脚本和来源说明。

## 最终自动生成清单

提交前从三个 release commit 重新生成依赖清单：

1. Web：`package-lock.json` / `pnpm-lock.yaml` → package/version/license。
2. Python：`requirements*.txt` + 实际训练环境 → distribution/version/license。
3. HarmonyOS：`oh-package-lock.json5` / `oh-package.json5` → package/version/license。
4. 单独人工核对字体、图标、数据集和预训练权重。

只有“来源已核对 + 许可已记录”的项目才能在 PPT/提交说明中写成确定性合规结论。
