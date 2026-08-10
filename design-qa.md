# WAVE Agent 界面 Design QA

- source visual truth: `C:\Users\ASUS\AppData\Local\Temp\codex-clipboard-870d82c1-d55b-49fd-b7de-d2bce634c84c.png`
- implementation screenshot: `D:\GitHub\WAVE-cloud\output\playwright\wave-agent-workflow-split-2048x1228-v2.png`
- viewport: Microsoft Edge, 2048 × 1228 CSS px, device scale factor 1
- source pixels: 2048 × 1228；包含约 122 px 浏览器外壳
- implementation pixels: 2048 × 1228；仅浏览器内容视口
- density normalization: 两张图均按原始 1× 像素查看；比较时忽略来源图的浏览器外壳，重点比较应用区域的左右分栏、聊天节奏和产物呈现
- state: Agent 已真实创建两步 detection 工作流，左侧显示对话与执行轨迹，右侧载入可编辑工作流画布

## Full-view comparison evidence

- 信息结构：实现保留参考界面“左侧对话、右侧产物”的主结构，工作流只在回复包含 workflow resource 后出现；普通对话仍使用完整聊天宽度。
- 字体与排版：正文使用项目既有 Roboto/系统回退，正文行高提升到 1.85，段落间距提升到 12 px，列表项也使用更松的纵向节奏。未发现拥挤、截断或异常换行。
- 间距与布局：2048 px 下聊天区宽 680 px，画布占据其余空间；比例接近参考界面的聊天/产物分配。输入框固定在聊天列底部，未遮挡消息或画布工具栏。
- 颜色与 token：继续使用 WAVE 的紫色主色、M3 surface 和 outline token；执行成功、等待和失败状态有独立语义颜色。
- 图像与图标：WAVE 品牌图使用现有 PNG，操作和状态使用项目现有 Font Awesome 图标；没有占位图、手绘 SVG 或 CSS 替代图标。
- 文案：用户只看到工作流摘要、执行步骤和“打开/全屏编辑”动作，内部 pipeline JSON 未显示。
- 交互：已验证发送工作流请求、自动进入双栏、右侧节点与连线加载、全屏编辑跳转、浏览器返回后恢复双栏。Edge 控制台错误 0，警告 0。

完整截图在原始像素下足以读清正文、执行轨迹、工具栏、节点和输出字段，因此本轮没有另做局部裁剪图。

## Findings

- 无 P0 / P1 / P2 遗留问题。
- [P3] 分栏状态下 WAVE 的工作区、项目、模型选择仍比 Roboflow 参考页更显眼。这些控件是 WAVE 的运行上下文入口，当前保留可见；后续可改成单行摘要加展开设置。

## Comparison history

1. 第一轮实现截图：`D:\GitHub\WAVE-cloud\output\playwright\wave-agent-workflow-split-2048x1228.png`
   - [P1] 520 px 聊天列仍使用四列上下文选择器，文字和控件发生重叠。
   - fix: 2048 px 视口下聊天列增至 680 px，并在分栏状态把上下文选择器改为两列。
2. 修正后截图：`D:\GitHub\WAVE-cloud\output\playwright\wave-agent-workflow-split-2048x1228-v2.png`
   - 选择器无重叠，正文、执行轨迹、输入区和右侧画布均完整可用。

## Implementation checklist

- [x] 普通回复不展示 pipeline 配置 JSON
- [x] Skill 和工具调用以有顺序、有状态的时间线呈现
- [x] 流式文本按动画帧合并更新，并使用无动画追随滚动
- [x] 工作流创建完成后自动切换桌面双栏
- [x] 右侧载入真实可编辑画布，并提供全屏编辑入口
- [x] 保留移动端资源链接作为工作流入口
- [x] 构建、Lint、页面测试、Edge 交互与控制台检查通过

final result: passed
