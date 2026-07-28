# 平台在线模型服务

## 能力范围

WAVE 平台支持把用户已上传的 ONNX 模型发布为本地在线服务。服务信息、状态、调用统计和 API Key 摘要保存在数据库中，后端进程重启后仍然存在。推理使用 `onnxruntime` 的 CPU Provider，返回模型对上传图片的真实输出，不生成模拟识别结果。

当前实现是平台内单机服务，不等同于 ModelArts、PAI-EAS 或 Kubernetes 的弹性云端部署。发布入口只接受 `.onnx` 文件；模型需要具有一个四维图像输入，并输出分类向量或常见 YOLO 检测张量。

## 用户流程

1. 登录后进入 `/models`，上传 ONNX 模型。
2. 在“我的模型”表格点击火箭图标，填写服务名称和置信度阈值。
3. 发布成功后立即获得调用地址和一次性显示的 API Key。
4. 在“在线服务”页查看状态、调用次数和模型文件。
5. 使用图片测试按钮上传 JPEG、PNG、WebP 或 BMP，页面显示类别、置信度、耗时和检测框。
6. 服务可以停止、启动、重启、轮换 API Key 或删除。删除服务不会删除模型文件。

API Key 只在创建或轮换时返回完整明文。列表和数据库只保存前缀与 SHA-256 摘要，不保存可恢复明文。

## API

下表使用兼容前缀 `/api/deploy`；同一组端点也挂载在 `/api/v1/deploy`。新客户端优先使用版本化前缀。

管理接口需要用户 JWT：

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/deploy/services` | 列出当前用户的服务 |
| `POST` | `/api/deploy/services` | 发布 ONNX 模型并返回一次性 API Key |
| `GET` | `/api/deploy/services/{id}` | 查看服务详情 |
| `POST` | `/api/deploy/services/{id}/stop` | 停止服务 |
| `POST` | `/api/deploy/services/{id}/start` | 启动已停止服务 |
| `POST` | `/api/deploy/services/{id}/restart` | 清理运行时缓存并重启服务 |
| `POST` | `/api/deploy/services/{id}/rotate-key` | 吊销旧 Key 并生成新 Key |
| `POST` | `/api/deploy/services/{id}/test-inference` | 使用 JWT 上传图片测试 |
| `DELETE` | `/api/deploy/services/{id}` | 删除服务及其服务级 Key |

公开推理接口不使用 JWT，要求请求头 `X-API-Key`：

```bash
curl -X POST "http://127.0.0.1:5000/api/deploy/inference/<service-id>" \
  -H "X-API-Key: wave_sk_..." \
  -F "file=@photo.jpg"
```

服务停止时返回 `409`；Key 缺失、错误或已轮换时返回 `401`。图片为空、超过 20 MB、格式无效、模型无法加载或输出不受支持时返回明确错误，不回退到假结果。

## 持久化

数据库表：

- `deployment_services`：模型、状态、调用地址、阈值、调用次数和生命周期时间。
- `deployment_api_keys`：所属服务、Key 前缀、不可逆摘要、使用和吊销时间。

开发环境启动时 `Base.metadata.create_all()` 会为现有 SQLite 数据库补建表；正式数据库使用 Alembic 迁移 `f1a2b3c4d5e6_add_deployment_services.py`。ONNX Runtime Session 是进程内缓存，重启后按数据库中的模型记录重新加载，不影响服务记录。

模型文件优先从 `DATA_DIR` 本地存储读取；启用 OBS 时可通过签名 URL 下载到本地缓存。`OBS_ENABLED=false` 可以在本地开发或隔离测试中明确禁用 OBS，避免机器上的真实 AK/SK 影响本地文件测试。

## 2026-07-23 验收

使用一个真实可执行的亮度分类 ONNX 完成 HTTP 全链路：

- 发布后获得服务 ID、调用地址和 `wave_sk_` API Key。
- 白色图片返回 `bright`，黑色图片返回 `dark`，证明结果来自模型输入而不是固定响应。
- 停止后调用返回 `409`，重新启动和重启后恢复调用。
- 轮换 Key 后旧 Key 返回 `401`，新 Key 返回 `200`。
- 删除临时服务后查询返回 `404`。
- 后端进程重启后，同一服务 ID、状态和调用次数仍存在，并再次成功返回 `dark`。

自动化检查见 `backend/tests/test_deployment_services.py` 和 `backend/tests/test_model_deployment_runtime.py`。
