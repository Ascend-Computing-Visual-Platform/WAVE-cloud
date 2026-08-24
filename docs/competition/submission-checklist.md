# 最终提交清单

目标提交日按竞赛通知执行。任何一项 P0 未通过，不应提前打 final tag。

## 1. Release 基线

- [x] WAVE-cloud、WAVE-client、WAVE-app 各自固定 release commit。
- [x] 所有自动化测试和 production build 已在对应 release 代码状态上重新执行；之后仅有证据文档/导出门禁类变更。
- [ ] WAVE-cloud 线上部署能追溯到同一 release commit/镜像。
- [ ] PPT、视频和文档中的版本号/日期与 release commit 一致。
- [ ] 最终 tag 只在验收完成后创建，不用临时 dirty worktree 打 tag。

## 2. 公网演示

- [x] 首页、隐私政策、用户协议、数据删除指南和备案链接正常。
- [ ] `/health` 快速返回，不超时。
- [ ] 登录成功，错误登录也在有界时间内返回。
- [ ] 演示账号权限和 workspace/project 数据准备完毕。
- [ ] Dataset / Version / TrainingJob / Model 页面可稳定打开。
- [ ] RF 旗舰任务保留日志、metrics 和 artifact。
- [ ] ONNX Service 能对固定输入返回真实结果。
- [ ] WebSocket/SSE/Agent 演示路径如需展示，现场前单独复测。

## 3. WAVE-client

- [x] 使用 clean main/release commit，不使用历史 runtime feature commit。
- [x] Docker Desktop/运行环境启动后 `验证WAVE-client.cmd` 全绿。
- [x] 证明 API 只监听 loopback、云能力被后端策略拒绝。
- [x] 已完成一次本机 1-epoch 训练 smoke，并产出 ONNX 与 Model artifact。
- [x] 源码包不含 `.wave-client`、SQLite、dataset、log、训练产物和离线镜像 tar。

## 4. WAVE-app

- [x] tracked source 不含 storePassword/keyPassword/私钥/签名材料路径。
- [x] signed APP 已从最终应用代码状态重新生成；后续仅有文档/`.gitignore` 收口变更。
- [x] package signature verify 通过并记录 SHA-256。
- [ ] 在真实 HarmonyOS Phone 安装并录制：首次隐私同意→登录→项目/任务→Camera→真实云推理/bbox。
- [ ] 录像中不暴露账号密码、API Key、证书或本机路径。

## 5. CodeArts 证据

- [ ] 需求/Spec 记录。
- [ ] Codebase index / 开发问答记录。
- [ ] 至少一个真实代码修改或 review 导致的后续修改。
- [ ] CodeArts 辅助生成/完善单元测试并实际通过。
- [ ] 至少一次真实调试记录。
- [ ] 部署/上线检查与华为云验证记录。
- [ ] 每条证据能对应 commit SHA、测试或部署结果。

## 6. Source export 与 Secret Gate

- [x] 只从 release commit 的 tracked files 导出源码。
- [x] 不打包 `.git`。
- [x] 不打包任何私有/runtime `.env*`；只允许已审计、无 Secret 的 tracked 示例/开发默认文件（如 `.env.example`、`.env.development`）。数据库、log、用户数据、模型/权重、cache、coverage、node_modules、venv 均不进入源码包。
- [x] 不打包 `.p12/.p7b/.cer/.key/.pem/.jks/.keystore/.profile` 等签名/证书材料。
- [x] 扫描源码 commit 和最终 ZIP 两次。
- [ ] 检查历史归档文件没有被误放进 ZIP。
- [ ] 解压 ZIP 到空目录，按 README 重新安装/构建一次。

## 7. 文档与合规

- [x] `docs/project-progress.md` 与当前实现/边界一致。
- [x] `docs/competition/release-status.md` 已更新至当前 release 状态；数据库/CodeArts/真机完成后需再做最终一次状态更新。
- [ ] 第三方 package/version/license 清单由最终 lockfile 自动重新生成。
- [ ] 数据集来源、许可、引用和使用边界逐案核实。
- [ ] 预训练权重/第三方模型来源单独记录。
- [ ] 所有 REAL / IMPLEMENTED / POC / SIMULATION 标签一致。
- [ ] 未完成能力不出现在“已实现”功能清单。

## 8. 提交包结构

建议：

```text
WAVE-Final/
  01-PPT/
    WAVE-作品介绍.pptx
    WAVE-作品介绍.pdf
  02-Demo/
    WAVE-演示视频.mp4
    演示环境与测试账号说明.pdf
  03-Code/
    WAVE-cloud/
    WAVE-client/
    WAVE-app/
  04-Engineering-Docs/
    需求分析与AI原生设计.pdf
    CodeArts开发全流程记录.pdf
    系统架构与部署方案.pdf
    测试报告.pdf
    使用说明.pdf
    第三方组件与许可证清单.pdf
    已知边界与复现说明.pdf
  05-Registration/
    审核通过的报名表.pdf
```

外层 ZIP 文件名严格按主办方通知要求使用学校、队长/负责人、联系电话、队名等字段，不在仓库中硬编码个人联系方式。

## 9. 最后 30 分钟演示预案

- [ ] 主演示使用预置固定数据和固定模型，避免现场长训练。
- [ ] 保留 RF 已完成 TrainingJob/Model 页面作为真实性证据。
- [ ] 现场只触发短推理/短 API，不依赖新云资源创建。
- [ ] 准备公网不可用时的录屏/截图，但明确标注为备份证据。
- [ ] 不在评委面前修改生产 `.env`、云密钥或数据库。
