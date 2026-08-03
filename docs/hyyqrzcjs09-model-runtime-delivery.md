# hyyqrzcjs09后端部署交付说明

## 任务范围

对应第三周“部署后端”中hyyqrzcjs09负责的模型实际运行服务：

- 模型可从本地文件或 OBS 缓存路径获取。
- 已发布模型服务能够稳定提供真实 ONNX Runtime CPU 推理。
- 支持服务健康检查、异常状态记录、停止/启动/重启和进程重启后的模型重新加载。
- 外部程序可通过服务地址和 `X-API-Key` 调用。

## 已完成能力

1. 发布闭环：用户上传 `.onnx` 模型后，可一键发布为在线服务，系统返回服务 ID、调用地址和一次性展示的 API Key。
2. 真实推理：后端使用 `onnxruntime` 加载用户模型，对上传图片执行真实推理，不返回固定模拟结果。
3. 健康检查：新增登录态健康检查 `/api/deploy/services/{service_id}/health` 和外部 API Key 健康检查 `/api/deploy/inference/{service_id}/health`。
4. 恢复机制：服务记录持久化在数据库；进程内 ONNX Session 缓存丢失后，会按模型记录从本地或 OBS 重新加载。
5. 异常可见：模型缺失、加载失败、图片无效、服务停止等错误会写入服务 `last_error`，便于页面和运维排查。

## 验收方式

自动化测试覆盖以下验收要求：

- 使用真实生成的亮度分类 ONNX 模型发布服务。
- 外部调用方通过服务地址和 API Key 调用。
- 连续调用 50 次均返回 `bright` 真实识别结果。
- 清空模型运行缓存后再次调用，服务可重新加载模型并返回 `dark` 结果。
- 服务停止后健康检查返回 `ready=false`。

测试文件：

- `backend/tests/test_deployment_services.py`
- `backend/tests/test_model_deployment_runtime.py`

建议验证命令：

```bash
python -m pytest backend/tests/test_deployment_services.py backend/tests/test_model_deployment_runtime.py
pre-commit run --all-files
docker compose build api
```
