# 云算力接入状态

> 当前状态只按真实 Provider 验收分级。Adapter、配置页、SKU 列表和 payload preview 都不等于真实云训练已打通。

## 1. 总览

| Provider | 当前状态 | 已有证据 | 主要缺口 |
|---|---|---|---|
| AutoDL | **已验证最小真实闭环** | 余额/实例、创建、训练、日志/状态、artifact、关机/释放 | 可靠队列、幂等/补偿、费用对账、长期稳定性 |
| 华为 ModelArts | **已验证最小真实闭环** | create、status/log、stop、OBS artifact、BSS 查询 | 多 worker 同步、容灾、幂等/补偿、跨地域、账单治理 |
| 阿里云 PAI | **未闭环** | 官方 SDK Adapter、独立 `ALIYUN_*` 配置、控制面代码 | 缺真实账号 create/status/log/stop/OSS artifact/释放验收 |

因此 WAVE 当前可以描述为：**已经真实打通 AutoDL 和华为 ModelArts 两条训练 Provider 最小链；PAI 仍处于待实机验收状态。**

## 2. 统一控制面目标

```text
TaskSpec / TrainingJob
      ↓
Provider adapter
      ↓
create → status/log → stop/release
      ↓
artifact sync
      ↓
WAVE Job / Model Registry
```

所有 Provider 都必须满足共同规则：

1. 浏览器不提交 AK/SK/token。
2. Secret 只在服务端环境或加密凭据存储中存在。
3. 日志、异常、响应和审计输出必须脱敏。
4. create/stop/release 必须有归属校验和稳定幂等语义。
5. Provider 真实状态/费用是最终事实，本地缓存和目录价格只是控制面数据。
6. 模拟 SKU/余额/价格必须显式标记来源。

## 3. AutoDL

已验证链：

```text
WAVE 数据/Job
→ AutoDL 实例
→ 真实训练
→ 日志/状态同步
→ artifact 回收
→ 关机/释放
```

当前实现还包括 AutoDL instance list 的 WAVE-owned response contract，避免前端直接消费未经验证的 Provider 原始 payload。

仍需加固：

- 将后台同步从 Web 进程迁移到可靠任务服务。
- create/stop/release 的持久幂等与失败补偿。
- 实例失联、超时、训练失败、artifact 不完整场景。
- 参考价、Provider 实际账单和平台收费的明确区分。

## 4. 华为 ModelArts

已验证链：

```text
TaskSpec
→ ModelArts create
→ status/log
→ OBS output/artifact
→ WAVE TrainingJob/model
→ stop/终态同步
```

仓库保留了一次可复核的 YOLO 实训记录：真实 ModelArts Job 使用 V100 完成 1 epoch，WAVE Job 同步为 succeeded，并回收 `best.pt`、`last.pt`、`results.csv`、`train_summary.json`、验证图片和 `best.onnx`；下载后的 ONNX 经过 checker 校验。更详细的真实 Job ID、OBS 前缀和兼容性说明保留在 [modelarts-live-operations.md](modelarts-live-operations.md) 和 Git 历史中。

平台也支持用户配置自己的华为云账号。用户凭据必须服务端加密持久化并按用户/workspace 授权使用，不能进入 TaskSpec、浏览器 localStorage 或普通日志。

仍需加固：

- job sync worker 从 Web worker 分离。
- 跨地域/多规格回归。
- IAM/OBS/SWR 最小权限模板。
- artifact 完整性与状态迁移的更强端到端测试。
- 真实费用/预算/对账。

## 5. 阿里云 PAI

当前代码已具备：

- 独立 `ALIYUN_*` 配置。
- PAI-DLC SDK create/status/log/stop Adapter。
- OSS/训练数据相关控制面准备。

但**尚无真实账号端到端训练记录**。因此：

- 不在 README/答辩中说“PAI 已打通”。
- 不用 mock/payload preview 代替 Provider 验收。
- 不把 PAI 与 AutoDL/ModelArts 放在同一完成级别。

升级为“已验证最小闭环”至少需要：

1. readiness 能准确识别配置缺口且不泄露 Secret。
2. 真实 create 获得 Provider Job ID。
3. status/log 持续同步。
4. stop 正常并确认资源释放。
5. OSS artifact 可回收并关联到 WAVE Job。
6. 覆盖错误凭据、无权限、地域错误、OSS 不可达、超时。

## 6. 费用与资源目录

WAVE 可以展示 Provider 资源、参考价、钱包/余额等信息，但必须区分：

- WAVE 本地资源目录/参考价。
- Provider API 实时返回值。
- Provider 最终账单。
- 未来可能存在的平台服务费。

当前尚未完成统一真实支付、退款和账单对账，因此不能把“价格展示”描述为“完整计费系统”。

## 7. 生产部署风险

当前部分同步 worker/Training Agent 可由 FastAPI lifespan 启动。Gunicorn 多 worker 下会产生多份进程内后台逻辑，这是生产 P0 风险。

生产前应完成：

- 独立 durable worker/queue 或可靠分布式锁。
- 持久任务租约、幂等、重试、取消、超时、恢复、补偿。
- 共享限流与预算保护。
- Secret manager/轮换。
- Provider 资源泄漏监控。
- 账单和 artifact 审计。

## 8. Provider 验收模板

任何新 Provider 只有满足下表，才能从“Adapter”升级到“已验证”：

| 维度 | 最低证据 |
|---|---|
| 身份 | readiness + 最小权限账号；无 Secret 泄露 |
| 创建 | 真实资源/Job ID；重复请求行为明确 |
| 运行 | status/log 可持续同步 |
| 停止 | stop/release 可重试且资源确实释放 |
| 产物 | artifact 可下载、校验并关联项目/版本 |
| 费用 | 数据来源清楚，不把参考价当最终账单 |
| 失败 | 权限/配额/网络/存储/超时错误可解释 |

更具体的配置见 [configuration.md](configuration.md)。
