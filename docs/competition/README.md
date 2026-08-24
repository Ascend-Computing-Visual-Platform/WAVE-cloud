# WAVE 竞赛交付索引

本目录只保存与最终提交、答辩和可复核证据直接相关的材料。产品与工程事实仍以 `docs/project-progress.md`、源码、测试和真实运行产物为准。

## 交付口径

WAVE 不是三个互不相关的作品，而是一套视觉 AI 工程平台在不同执行边界下的产品族：

- **WAVE-cloud**：部署在华为云上的多人 Web 控制面，承载数据、训练、工作流、模型、Agent/MCP 和云算力接入。
- **WAVE-client**：本机私有版，数据、训练和服务固定在本机，后端策略禁止云算力、外部 OAuth、在线 Agent/MCP 等能力。
- **WAVE-app**：HarmonyOS 原生移动端，连接 WAVE-cloud 完成项目/任务管理和相机推理等移动场景。
- **Ascend 310**：边缘部署可行性验证目标，当前以工程 POC 证据展示，不等同于统一生产 Serving。

竞赛题目要求使用 CodeArts 代码智能体完成复杂软件工程问题，并提交可运行产品、PPT、演示和源码。因此答辩必须区分：

1. **CodeArts**：比赛要求的开发过程工具，用于需求、代码、测试、调试和部署收口；证据必须来自真实 CodeArts 使用记录。
2. **WAVE Agent**：WAVE 产品自身的 Agent/MCP 能力；它是作品功能，不可替代 CodeArts 开发过程证据。

## 本目录

| 文件 | 用途 |
|---|---|
| [release-status.md](release-status.md) | 最终提交前的事实状态与阻塞项 |
| [evidence-matrix.md](evidence-matrix.md) | 评分点到证据、PPT 页和演示动作的映射 |
| [codearts-evidence.md](codearts-evidence.md) | CodeArts 真实开发记录模板与最低闭环要求 |
| [third-party-and-data.md](third-party-and-data.md) | 第三方组件、模型、数据来源与许可边界 |
| [submission-checklist.md](submission-checklist.md) | 最终 ZIP、演示环境、源码和材料检查清单 |

## 状态标签

- **REAL**：真实用户/真实数据/真实 Provider 或真实设备链路，有可复核结果。
- **IMPLEMENTED**：功能代码和自动化测试完整，但未必完成目标生产环境实机验收。
- **POC**：工程可行性验证，仅证明有限边界内成立。
- **SIMULATION**：明确模拟，只验证控制面或交互。
- **NOT DELIVERED**：尚未形成可作为作品能力宣称的闭环。

任何 PPT、视频、README 或答辩口述都必须沿用这套标签，不得把存在页面、Adapter、模拟响应或单次 POC 写成生产能力。
