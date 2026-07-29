# WAVE-cloud 华为云 CCE 低成本测试部署

> 本目录只保存 Kubernetes 配置样例，不作为新人教程主入口。日常部署、从本地开发切换到 CCE 测试、CloudShell 唤醒后 kubeconfig 恢复、SWR 登录、镜像推送、外部访问和省钱释放流程统一见 [docs/cce-swr-deploy-guide.md](../docs/cce-swr-deploy-guide.md)。

该目录默认部署一个前后端整合镜像，适合功能测试，不用于高可用生产环境。

## 默认低成本结构

- 1 个 CCE 工作节点
- 1 个应用 Pod、1 个副本
- 前端静态文件和后端 API 位于同一个容器
- SQLite 数据库保存在 10Gi EVS PVC
- Dataset 文件上传到一个私有 OBS 测试桶
- Service 使用 ClusterIP，不创建 ELB 和公网 EIP
- 云算力提供器保持 `simulation`，不会创建 ModelArts 等计费资源
- 通过 `kubectl port-forward` 临时访问系统

## 1. 构建并推送整合镜像

在仓库根目录执行，替换组织名和版本号：

```bash
IMAGE_TAG=test-v1
SWR_NAMESPACE=你的SWR组织名
IMAGE=swr.cn-east-3.myhuaweicloud.com/${SWR_NAMESPACE}/acvp-cloud:${IMAGE_TAG}

docker build -f deploy/Dockerfile -t "$IMAGE" .
docker push "$IMAGE"
```

在 `k8s/deployment.yaml` 中把镜像地址替换为上面的 `IMAGE`。
每次代码更新都使用新标签，例如 `test-v2`，避免节点继续使用旧缓存。

## 2. 配置 OBS 地址

编辑 `k8s/configmap.yaml`：

```yaml
OBS_URL: "https://你的桶名.obs.cn-east-3.myhuaweicloud.com"
```

测试桶建议使用私有桶，并仅给测试 IAM 用户授予该桶所需的列举、上传、下载和删除权限。

## 3. 创建命名空间和 Secret

不要把真实 Secret 写入仓库。先创建命名空间：

```bash
kubectl apply -f k8s/namespace.yaml
```

先生成用于加密账号 AK/SK 的 Fernet 主密钥：

```bash
CREDENTIAL_ENCRYPTION_KEY=$(openssl rand -base64 32 | tr '+/' '-_')
```

该值必须长期保留。更换或丢失后，数据库中的既有 AK/SK 密文将无法解密。

再直接创建 Secret：

```bash
kubectl -n wave-cloud create secret generic wave-cloud-secret \
  --from-literal=JWT_SECRET='替换为长随机字符串' \
  --from-literal=SHARED_TEST_USERNAME='tester' \
  --from-literal=SHARED_TEST_PASSWORD='替换为强密码' \
  --from-literal=CREDENTIAL_ENCRYPTION_KEY="$CREDENTIAL_ENCRYPTION_KEY" \
  --from-literal=HW_AK='替换为测试IAM用户AK' \
  --from-literal=HW_SK='替换为测试IAM用户SK'
```

如果 Secret 已存在，使用以下幂等方式更新：

```bash
kubectl -n wave-cloud create secret generic wave-cloud-secret \
  --from-literal=JWT_SECRET='替换为长随机字符串' \
  --from-literal=SHARED_TEST_USERNAME='tester' \
  --from-literal=SHARED_TEST_PASSWORD='替换为强密码' \
  --from-literal=CREDENTIAL_ENCRYPTION_KEY="$CREDENTIAL_ENCRYPTION_KEY" \
  --from-literal=HW_AK='替换为测试IAM用户AK' \
  --from-literal=HW_SK='替换为测试IAM用户SK' \
  --dry-run=client -o yaml | kubectl apply -f -
```

应用启动时会把 Secret 中的 AK/SK 和 ConfigMap 中的 OBS_URL 加密绑定到共享测试账号。数据库只保存密文；明文 SK 不会写入账号表、接口响应或浏览器。Kubernetes Secret 中的 AK/SK 作为启动导入源保留，便于重建 PVC 或轮换密钥。

## 4. 部署与检查

```bash
kubectl apply -k k8s/
kubectl -n wave-cloud rollout status deployment/wave-cloud
kubectl -n wave-cloud get pods,svc,pvc
kubectl -n wave-cloud logs deployment/wave-cloud --tail=100
```

后端健康检查：

```bash
kubectl -n wave-cloud port-forward service/wave-cloud 5000:80
```

然后浏览器访问：

```text
http://127.0.0.1:5000
http://127.0.0.1:5000/health
```

登录账号为 Secret 中的 `SHARED_TEST_USERNAME` 和 `SHARED_TEST_PASSWORD`。

## 5. 修改配置后重启

ConfigMap 或 Secret 更新后执行：

```bash
kubectl -n wave-cloud rollout restart deployment/wave-cloud
kubectl -n wave-cloud rollout status deployment/wave-cloud
```

## 6. 不使用时如何省钱

先停止应用 Pod：

```bash
kubectl -n wave-cloud scale deployment/wave-cloud --replicas=0
```

恢复：

```bash
kubectl -n wave-cloud scale deployment/wave-cloud --replicas=1
```

注意：缩容为 0 只停止应用，不会停止 CCE 工作节点、EVS 云硬盘或其他云资源的计费。长时间不用时还需要在华为云控制台停止或删除工作节点，并确认没有 ELB、EIP、NAT、ModelArts 实例等资源继续运行。PVC 对应的 EVS 和 OBS 存储仍可能产生少量费用。

不要直接删除 PVC，除非确认可以丢弃 SQLite 中的账号、项目和标注元数据。

## 生产环境差异

正式多人或高可用部署应改用 GaussDB/RDS、多个副本、Ingress/ELB、HTTPS、独立日志服务和更严格的 Secret/KMS 管理。本目录默认值仅面向低成本测试。
