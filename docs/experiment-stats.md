# 训练版本对比统计

训练任务会把统计索引保存在数据库，并把每个已结束任务的 JSON 副本写入用户自己的 OBS。OBS 路径与项目图片共用 `datasets/<项目名>/` 前缀，统计文件位于：

```text
datasets/<项目名>/experiments/<实验批次>/<任务 ID>.json
```

`UserStorage` 会自动补上用户隔离前缀，因此不同用户不会读到彼此的统计文件。没有配置用户 OBS 时，开发环境会使用现有本地存储回退；生产环境应为用户配置 OBS 凭据。

## 两版代码测试

两版服务使用同一个数据库和同一个项目 OBS 账号，分别设置不同的部署版本：

```text
WAVE_RELEASE_ID=baseline-<git-sha>
WAVE_RELEASE_ID=candidate-<git-sha>
```

首次部署包含此功能的版本前，在同一个数据库执行一次 `alembic upgrade head`，再启动两版服务。

如果使用 Kubernetes 的 `kubectl set image` 更新镜像，还要同步更新环境变量：

```bash
kubectl set env deployment/wave-cloud WAVE_RELEASE_ID=baseline-<git-sha> -n wave-cloud
```

创建两版任务时，在任务规格中传入同一个 `experiment_id`，并保持数据集版本、训练参数、算力规格和随机种子一致。

## 查询和导出

```text
GET /api/jobs/experiments/{experiment_id}/compare?project_id=<项目ID>
GET /api/jobs/experiments/{experiment_id}/export?format=json&project_id=<项目ID>
GET /api/jobs/experiments/{experiment_id}/export?format=csv&project_id=<项目ID>
```

对比接口按 `release_id` 分组，返回任务数量、成功率、排队时长、训练时长和总时长的平均值、P50、P95、最终数值指标平均值，以及每个任务的 OBS 统计文件路径。代码更新、容器重启不会删除这些记录；只要继续连接原数据库和原 OBS 账号，历史结果仍可查询。
