# WAVE Skills

WAVE Skills 的唯一内容源位于 `plugins/wave-agent/skills/`。Codex、
Claude Code、MCP 客户端和 WAVE 内置 Agent 不维护第二份隐藏 Skill
提示词。

## Registry 与选择

`SkillRegistry` 扫描一级子目录中的 `SKILL.md`，严格解析 YAML
frontmatter 的 `name` 和 `description`。启动索引不加载正文；选中后才
读取正文、所需 `references/*.md` 并检查依赖工具是否存在。

选择优先级：

1. 用户显式写 `$skill-name`；
2. 已配置的系统 LLM 根据全部 description 选择；
3. LLM 不可用时使用范围有限、可预测的中英文匹配；
4. 无唯一匹配时返回可用 Skill 列表，不猜测操作。

目录缺失、frontmatter 无效、Skill 未知或依赖工具缺失都会返回明确错误。

## 当前 Skills

| Skill | 主要工具 | 风险与停止条件 |
|---|---|---|
| `wave-build-workflow` | `project_overview`, `workflow_create` | Tier 1；只生成可编辑草稿，架构变量不明时给出结构化选择 |
| `wave-project-overview` | `project_overview` | Tier 0；项目不唯一时询问 |
| `wave-dataset-audit` | `dataset_audit` | Tier 0；只报告现有数据可计算指标 |
| `wave-train-yolo` | `training_prepare`, `proposals_get` | Tier 2；批准前不创建 Job/算力 |
| `wave-monitor-training` | `training_status`, `training_logs` | Tier 0；日志最多返回有界 tail |
| `wave-publish-onnx` | `models_get`, `deployment_prepare`, `deployment_status` | Tier 2；仅支持可访问的 ONNX |

### 场景化工作流

先读取当前项目可见能力，再识别用户业务场景。只有输入类型、任务类型等
会改变 DAG 结构的信息不明确时，才返回带影响说明和推荐项的选择卡片。
信息充分后，Agent 使用编辑器已注册块构建完整依赖图，并生成初始分层
坐标；画布按 `$inputs.*`、`$steps.*` 和 outputs selector 恢复真实分支，
不会把所有步骤强制串成直线。

回复同时给出场景化采集、指标、阈值和联调建议，并列出仍需配置的模型、
数据源、ROI 和处理器。自定义 Python 块只允许
`generated_code_execution: false` 的配置占位符。生成结果是可编辑草稿；
真实训练和部署继续走服务端 proposal 与人工审批。

### 项目概览

汇总项目、数据集、版本、标注、训练、模型和部署，并按返回的
`real`、`simulation`、`poc`、`placeholder` 标签陈述能力。它不会根据
页面存在或 WAVE 本地状态推断真实 Provider 成功。

### 数据集审计

当前可计算图片数、标注完成率、类别分布、划分、空标注、异常框以及
有证据的潜在泄漏。模糊度、视觉多样性、真实标签正确率等无法由现有
数据证明的项目会列入 `not measured`。畸形 JSON、非数值和非有限坐标
会作为无效标注记录，不会中断审计；散点、类别、重复组和热力图图片 ID
均有固定上限，并在截断时返回 `truncatedFields`。

### YOLO 训练

校验项目版本、train/valid、不可变图片快照、标注完成度，并要求 train
和 valid 各自至少有一个有效检测框；随后校验模型、参数、Provider、
SKU、readiness、余额和成本模式。用户
未提供的参数会在 proposal 的 `defaults_applied` 中明确标识；不会静默
改成 `coco8.yaml`。缺少或失效的图片快照必须重新生成版本，Agent 不会
用当前数据集冒充旧版本。自动化测试默认使用 Fake Provider，不创建真实
付费实例。

### 训练监控

分别展示 WAVE 状态和 Provider/算力会话状态。用户要求日志，或任务失败
需要证据时才调用 `training_logs`；状态响应会排除任意长度日志字段，
日志工具最多返回 12,000 字符，内置 Agent 默认请求 4,000 字符。

### ONNX 发布

只为归属当前项目、当前用户可访问、文件存在且能由生产使用的 ONNX Runtime CPU
Provider 实际加载的 `.onnx` 模型创建 proposal。内置 Agent 先调用
`models_get`，再调用 `deployment_prepare`；批准时会重新校验并复用
现有持久化 ONNX Runtime CPU 服务。它是单机 CPU 服务，不代表弹性云
部署、高可用或 Ascend 部署。明文服务 Key 只显示一次。

## 作者约束

Skill 只描述触发条件、输入、流程、成功标准、停止条件和输出格式。它
不得保存 Token、访问数据库、调用 Shell、批准自己的 proposal，或把
无法计算的指标写成事实。新增 Skill 时必须同时：

1. 增加唯一目录和 YAML frontmatter；
2. 在 Registry 中声明受控工具依赖；
3. 在 Gateway policy 中注册固定 schema 的工具；
4. 覆盖显式、隐式、缺上下文、负向、边界和失败测试；
5. 更新插件与本文档。

校验命令：

```powershell
Push-Location backend
python -m pytest tests/test_vela_skills.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```
