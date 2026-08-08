# 六案例实施材料包

本目录把六个 Demo 的方案转换成可执行契约。`cases.json` 是唯一配置入口，包含数据根目录、来源与许可状态、固定划分策略、模型、训练参数、部署输入输出、验收指标和待实现能力；`readiness-report.md` 是 2026-08-02 对本机真实数据的审计快照。

## 重新生成

使用带后端依赖的 Python：

```powershell
& 'C:\Users\ASUS\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' tools/prepare_demo_cases.py --report demo_cases/readiness-report.md
```

单案扫描和无扫描汇总：

```powershell
python tools/prepare_demo_cases.py --case kvasir-polyp-segmentation
python tools/prepare_demo_cases.py --aggregate-existing --report demo_cases/readiness-report.md
```

换机器时通过 `cases.json` 中记录的环境变量覆盖路径，也可使用 `--root case-id=D:\path`。脚本不修改原始数据。

## 生成结果

每案在 `artifacts/demo-readiness/generated/<case-id>/` 生成：

- `manifest.csv`：固定 train/val/test 样本清单；
- `dataset-summary.json`：真实统计、检查证据和数据版本；
- `dataset-card.md`：来源、许可、复现规则和限制；
- `task-spec.json`：可由 WAVE 后端解析的训练契约；
- `deployment-contract.json`：输入输出、应用方式和验收标准。

“可开始实现”表示技术输入完整，可据此开发 runner、服务和 Workflow handler；“训练部署闭环”仍需留下真实 TrainingJob、模型产物、固定测试集评估、在线服务或设备日志。
