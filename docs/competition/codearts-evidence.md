# CodeArts 开发证据模板

本文件不是历史使用证明，也不得据此声称过去所有代码由 CodeArts 生成。它定义最终收口阶段需要**真实完成并留档**的 CodeArts 使用链，以满足比赛对 AI 原生开发过程的可复核要求。

## 最低闭环

至少选择一个实际 release hardening 任务，在 CodeArts 中完成以下步骤并保存证据：

| 阶段 | 建议任务 | 必留证据 |
|---|---|---|
| 需求/Spec | 将最终竞赛交付目标拆成验收条件，例如公网数据库 fail-fast、source export、secret gate | CodeArts 对话/Spec 截图、需求文本、时间 |
| Codebase/问答 | 让 CodeArts 基于仓库索引解释 `TaskSpec → TrainingJob → Provider/Training Agent → Artifact` 或目标模块 | Codebase 查询截图、回答摘要、涉及文件 |
| 代码修改 | 让 CodeArts 对一个真实问题生成或修改代码 | diff/文件、提交 SHA、说明哪些部分由 CodeArts 辅助 |
| 单元测试 | 让 CodeArts补充测试并实际运行 | 测试代码、执行命令、通过/失败结果 |
| 调试 | 使用 CodeArts 分析至少一次真实失败或 lint/test/build 问题 | 错误截图、建议、最终修复 |
| 部署/上线 | 使用 CodeArts 检查或修改部署配置，并在华为云目标环境验证 | 部署配置 diff、流水线/部署截图、URL/健康结果 |

## 建议使用本轮真实 release 任务

优先选择这些确实存在的问题，而不是为了截图制造无意义改动：

1. 数据库连接 fail-fast：为 MySQL/PostgreSQL driver 设置有界连接超时并补单测。
2. 前端依赖契约：将直接 import 的 CodeMirror/Lezer 包显式声明，并修正 pnpm build policy。
3. competition source export：只导出 tracked source，排除 Secret、runtime data、模型和 `.git`。
4. secret scan：对提交树与最终 ZIP 做两层扫描。
5. 公网数据库恢复后的 `/health` / login / project smoke 与部署配置复核。

如果这些修改已经由其他工具先完成，不应倒签成 CodeArts 产出。可以在 CodeArts 中选择仍未完成的真实任务，或者让 CodeArts基于当前 diff 做 code review、补充测试、发现问题并形成后续真实修改。

## 记录格式

每条记录使用以下字段：

```text
Record ID:
Date/time:
CodeArts feature: Codebase / Q&A / Spec / Code generation / Unit test / Debug / Deployment
Goal:
Prompt/Spec summary:
Files inspected:
Files changed:
Commit SHA:
Tests/build:
Deployment/result:
Evidence screenshot/file:
Human review decision:
```

## 真实性规则

- 不伪造、补画、重做历史 CodeArts 截图来冒充早期开发过程。
- 不声称“全项目代码由 CodeArts 生成”，除非能逐项证明。
- 可以准确表述为“在最终 release hardening 中，使用 CodeArts 完成从需求/Codebase 到代码、单测、调试和部署验证的 AI 原生闭环”。
- WAVE Agent 是产品功能，不能作为 CodeArts 使用证据。
- ChatGPT、Codex 或其他模型参与的代码应按实际情况描述，不替换 CodeArts 记录。

## PPT 最终页面

建议只放 4–6 张代表性截图，按时间线展示：

`Spec → Codebase → Code/Test → Debug → Deploy`

每张截图旁附一个 commit/test/deploy 结果，证明 CodeArts 的建议最终进入了可运行产品，而不是只展示聊天窗口。
