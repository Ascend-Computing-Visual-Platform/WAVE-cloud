# TrainStudio 低代码训练配置

TrainStudio 是 WAVE-cloud 的项目内低代码训练配置能力，入口为项目侧栏的 **模型 / 训练**，路由为 `/projects/:projectSlug/train`。首期目标是把训练任务规格、数据集结构校验、Pipeline Preview 和 Provider dry-run 命令打通；真实训练、远程 SSH 执行和云资源创建仍需后续审批与执行层实现。

## 本地 Docker 运行

在仓库根目录准备 `.env` 后启动控制台：

```powershell
docker compose up --build
```

访问：

- 前端：http://127.0.0.1:5173
- 后端健康检查：http://127.0.0.1:5000/health

打开前端后进入某个项目，在 **数据集** 页或 **标注** 页点击 **训练模型**，或从项目侧栏进入 **训练**。默认会填入：

- 数据集路径：`E:\test_drone_data`
- 任务：检测
- 模型：YOLOv26
- Provider：本地 Docker
- 导出：ONNX + Ascend OM

## YOLO 数据集结构

YOLO 校验支持两种常见目录：

```text
E:\test_drone_data
  data.yaml
  images/
    train/
    val/
  labels/
    train/
    val/
```

或：

```text
E:\test_drone_data
  data.yaml
  train/
    images/
    labels/
  val/
    images/
    labels/
```

校验只读取目录、`data.yaml` 和文件名统计，不会执行训练脚本。

## dry-run 边界

`POST /api/pipelines/dry-run` 只生成命令，不会执行 Docker、SSH、ModelArts 或 PAI 调用。

- `local_docker`：生成 `scripts/run-local-gpu-train.ps1` 和底层 `docker run` 命令。执行该脚本会构建 `docker/trainer.Dockerfile` 并在本地 GPU 上启动训练。
- `ssh_gpu`：生成 `scp` / `ssh` 模板，并列出需要的 profile 字段。
- `huawei_modelarts`：生成脱敏提交 payload 预览，不记录 AK/SK。
- `aliyun_pai`：生成脱敏 PAI DLC payload 预览，不记录 AccessKey/Secret。

真实训练提交、远程命令执行和云资源创建必须另走人工审批。

## 本地 GPU 冒烟训练

仓库提供一个最小真实训练 runner，用于先验证本机 GPU、数据集和 artifacts 链路。

如果本机已有 `yolo26` Conda 环境，推荐先走 Conda 路径：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-local-gpu-train-conda.ps1 `
  -CondaEnv yolo26 `
  -DatasetPath "E:\test_drone_data" `
  -Model yolo11n.yaml `
  -Epochs 1 `
  -ImgSz 320 `
  -Batch 4 `
  -Workers 0 `
  -Fraction 0.05
```

Docker 路径用于验证容器化训练：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-local-gpu-train.ps1 `
  -DatasetPath "E:\test_drone_data" `
  -Model yolo11n.yaml `
  -Epochs 1 `
  -ImgSz 320 `
  -Batch 4 `
  -Workers 2 `
  -Fraction 0.2
```

输出会写入 `artifacts/train-runs/<run-name>/`。脚本会为训练运行时生成一份 `runtime-data.yaml`，覆盖原始 `data.yaml` 中可能过期的 `path`。
