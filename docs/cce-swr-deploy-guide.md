# CCE / SWR 低成本部署操作记录

本文记录 WAVE-cloud 在华为云 CCE 上的测试部署流程，适合测试和部署工程师按步骤恢复环境、更新代码、验证服务状态。当前目标是低成本测试，不默认开启公网业务入口。

## 当前部署结构

```text
本地 WSL / Windows
  | build Docker image
  | docker login / push
  v
华为云 SWR 镜像仓库
  | CCE 节点拉取镜像
  v
CCE 集群 acvp-cloud-cce
  namespace: acvp-cloud
    - backend Deployment
    - frontend Deployment
    - backend-service ClusterIP:5000
    - frontend-service ClusterIP:5173
    - ConfigMap: 非敏感配置
    - Secret: AK/SK/JWT 等敏感配置
OBS 桶 test-acvp-cloud
  - 存放数据集上传文件
```

## 关键结论

- CCE 控制台显示 `frontend` / `backend` 为 `运行中 1/1`，说明 Pod 已正常运行。
- CloudShell 报 `localhost:8080 refused` 时，不是 CCE 挂了，而是当前 CloudShell 没有 kubeconfig。
- WSL 报 `context deadline exceeded` 时，多半是本地网络无法访问 CCE API Server 公网地址。
- 推镜像时报 `Authenticate Error - Get user token error`，说明 SWR 登录失效，需要重新生成并执行登录命令。
- 省钱测试阶段不需要 ELB / Ingress / EIP，优先用 `kubectl port-forward` 临时访问。

## 给本地开发者的首次配置路线

如果以前只在本地用 `docker compose up --build` 开发，需要先理解本地和云端的分工：

```text
本地 WSL / Windows
  - 改代码
  - 本地测试
  - 构建 Docker 镜像
  - 推送镜像到 SWR

华为云 SWR
  - 保存镜像
  - 供 CCE 节点拉取

华为云 CCE / CloudShell
  - 创建命名空间、ConfigMap、Secret
  - 创建 Deployment / Service
  - 重启应用、查看 Pod、验证服务
```

第一次从纯本地开发切到云端测试时，按这个顺序做：

1. 在本地确认 Docker 能正常构建项目。
2. 在华为云创建或确认 OBS 测试桶，例如 `test-acvp-cloud`。
3. 在 SWR 创建组织，例如 `acvp-cloud`。
4. 在本地 WSL 执行 SWR 登录命令。
5. 在本地 WSL 构建并推送 backend / frontend 镜像。
6. 在 CCE 控制台创建低成本测试集群和 1 个工作节点。
7. 在 CloudShell 配置 kubeconfig。
8. 在 CloudShell 创建 `acvp-cloud` 命名空间。
9. 在 CloudShell 创建 ConfigMap 和 Secret。
10. 在 CloudShell 应用 `k8s/` YAML 或手动创建 Deployment / Service。
11. 用 `kubectl get pods -n acvp-cloud` 确认前后端为 `1/1 Running`。
12. 用集群内 curl 或临时端口转发验证服务。

日常更新代码时，不需要重新创建 CCE 集群、OBS 桶、SWR 组织、命名空间、ConfigMap 和 Secret。通常只需要：

```text
本地 build + push 新镜像
CloudShell rollout restart
CloudShell 查看 Pod 和服务状态
```

## 终端分工

不要把所有命令都放在同一个地方执行。当前低成本测试环境建议这样分：

| 操作 | 在哪里执行 | 原因 |
|---|---|---|
| `docker buildx build --push` | 本地 WSL | 本地有代码和 Docker Desktop |
| `docker login swr...` | 本地 WSL | 推送镜像前需要登录 SWR |
| `kubectl get pods` | CloudShell | CloudShell 更稳定地访问 CCE |
| `kubectl patch/scale/rollout` | CloudShell | 这些命令直接操作 CCE 集群 |
| 修改 `.env` 本地联调 | 本地 WSL / VS Code | 只影响本地 Docker 或本地后端 |
| 修改 ConfigMap / Secret | CloudShell 或 CCE 控制台 | 影响云端 Pod |

如果 CloudShell 休眠后 `kubectl` 报 `localhost:8080 refused`，先按第 1 节恢复 kubeconfig。
## 1. CloudShell 唤醒后的 kubectl 恢复

CloudShell 是临时环境，休眠或重新打开后可能丢失 `~/.kube/config`。先检查：

```bash
kubectl config current-context
kubectl get nodes
```

如果看到：

```text
The connection to the server localhost:8080 was refused
```

说明 `kubectl` 没有加载 CCE 配置。处理方法：

1. 打开华为云 CCE 控制台。
2. 进入集群 `acvp-cloud-cce`。
3. 进入 `集群访问配置` 或 `命令行工具 / kubectl 配置`。
4. 选择 `内网访问`，复制完整 kubeconfig YAML。
5. 在 CloudShell 执行：

```bash
mkdir -p ~/.kube
nano ~/.kube/config
```

把完整 YAML 粘贴进去，不要直接把 YAML 当命令运行。

保存 nano：

```text
Ctrl + O
Enter
Ctrl + X
```

然后设置权限并验证：

```bash
chmod 600 ~/.kube/config
kubectl config current-context
kubectl get nodes
kubectl get pods -n acvp-cloud
```

正常结果示例：

```text
CloudShell
NAME            STATUS   ROLES    AGE   VERSION
192.168.0.248   Ready    <none>   4d    v1.35.3-r0-35.0.8

NAME                         READY   STATUS    RESTARTS   AGE
backend-xxxxxxxxxx-xxxxx     1/1     Running   0          1h
frontend-xxxxxxxxxx-xxxxx    1/1     Running   0          1h
```

## 2. 本地 WSL 访问 CCE 的说明

本地 WSL 的 `kubectl` 如果连接：

```text
https://123.60.xxx.xxx:5443
```

并报：

```text
context deadline exceeded
```

通常是本地网络无法访问 CCE API Server。可选处理：

- 继续在 CloudShell 操作 CCE，最简单。
- 临时开启 CCE API Server 公网访问，并下载公网 kubeconfig 到 WSL。
- 用完后关闭公网访问，减少安全风险。

注意这里的公网访问是 `kubectl` 管理集群用的 API Server 公网访问，不等于业务前端对外公网访问。

## 3. SWR 登录方法

本地推镜像前必须登录 SWR。登录失效时会出现：

```text
failed to fetch oauth token: denied: Authenticate Error - Get user token error
```

重新登录方法：

1. 打开华为云 `容器镜像服务 SWR`。
2. 进入 `我的镜像`。
3. 点击 `客户端上传`。
4. 点击或复制 `生成登录指令`。
5. 在本地 WSL 执行控制台生成的命令。

命令格式通常类似：

```bash
docker login -u <区域/账号信息> -p <临时登录密码或Token> swr.cn-east-3.myhuaweicloud.com
```

看到以下输出才算成功：

```text
Login Succeeded
```

不要把 SWR 登录密码、AK、SK 写入仓库文档或提交记录。

## 4. 更新代码后的镜像构建与推送

在本地仓库根目录执行。当前项目使用前后端两个镜像：

```bash
docker buildx build --provenance=false --sbom=false \
  -f backend/Dockerfile \
  -t swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-backend:dev \
  --push .
```

```bash
docker buildx build --provenance=false --sbom=false \
  -f frontend/Dockerfile \
  -t swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-frontend:dev \
  --push .
```

如果只是第一次构建或依赖变更，等待时间会比较长；如果多数步骤显示 `CACHED`，说明复用了缓存。

## 5. 在 CCE 中重启应用

镜像推送成功后，在已配置好 kubeconfig 的 CloudShell 里执行：

```bash
kubectl rollout restart deployment backend -n acvp-cloud
kubectl rollout restart deployment frontend -n acvp-cloud
```

观察滚动更新：

```bash
kubectl get pods -n acvp-cloud
kubectl rollout status deployment/backend -n acvp-cloud
kubectl rollout status deployment/frontend -n acvp-cloud
```

目标状态：

```text
backend   1/1 Running
frontend  1/1 Running
```

如果出现 `ImagePullBackOff`，优先检查：

- 镜像是否成功 push 到 SWR。
- Deployment 里的镜像地址是否写对。
- CCE 镜像拉取密钥是否存在，例如 `default-secret`。
- SWR 组织名、镜像名、tag 是否一致。

如果出现 `CrashLoopBackOff`，优先查看日志：

```bash
kubectl logs -n acvp-cloud deployment/backend --tail=200
kubectl logs -n acvp-cloud deployment/frontend --tail=200
```

## 6. 服务连通性验证

查看服务：

```bash
kubectl get svc -n acvp-cloud
```

低成本测试版通常应看到：

```text
backend-service    ClusterIP   ...   5000/TCP
frontend-service   ClusterIP   ...   5173/TCP
```

在集群内部测试后端：

```bash
kubectl run curl-test -n acvp-cloud --rm -it \
  --image=curlimages/curl \
  --restart=Never -- \
  curl http://backend-service:5000/health
```

期望返回：

```json
{"ok":true}
```

## 7. 临时访问前端

省钱测试阶段不配公网 ELB 时，可以使用端口转发。

在 CloudShell 或本地可连 CCE 的终端执行：

```bash
kubectl port-forward -n acvp-cloud svc/frontend-service 5173:5173
```

然后访问：

```text
http://127.0.0.1:5173
```

后端也可以临时转发：

```bash
kubectl port-forward -n acvp-cloud svc/backend-service 5000:5000
```

访问：

```text
http://127.0.0.1:5000/health
```

CloudShell 的端口转发只适合临时验证。真正让团队外部访问时，再配置 ELB 或 Ingress。

## 可选：让前端临时支持外部公网访问

低成本测试默认不开放公网。如果确实需要让别人从浏览器访问，可以临时使用 `EIP + NodePort`，测试完成后及时解绑并释放 EIP。

基本链路是：

```text
浏览器
  -> EIP 公网 IP
  -> CCE 工作节点
  -> NodePort 端口
  -> frontend-service
  -> frontend Pod
```

操作要点：

1. 给 CCE 工作节点绑定一个按需 EIP。
2. 把 `frontend-service` 改成 `NodePort`，例如暴露 `30191`。
3. 给节点安全组入方向放通 `TCP 30191`。
4. 浏览器访问 `http://<EIP>:30191`。

示例命令：

```bash
kubectl patch svc frontend-service -n acvp-cloud -p '{"spec":{"type":"NodePort","ports":[{"port":5173,"targetPort":5173,"protocol":"TCP","nodePort":30191}]}}'
kubectl get svc -n acvp-cloud
```

如果看到：

```text
frontend-service   NodePort   ...   5173:30191/TCP
```

说明 Service 已经暴露节点端口。此时还必须在华为云安全组里放通 `30191/TCP`。

常见误区：

- 只访问 `http://<EIP>` 会走 80 端口，当前服务不会响应。
- 只买 EIP 不够，还要绑定到节点或 ELB。
- `frontend-service` 如果仍是 `ClusterIP`，外部不能通过节点端口访问。
- 测试完成后要解绑并释放 EIP，否则会继续计费。

如果以后要给团队长期访问，应优先改为 `ELB / Ingress / HTTPS`，不要长期使用裸 NodePort。

## 单节点集群的更新策略

当前省钱版 CCE 通常只有 1 个工作节点。默认 `RollingUpdate` 会先创建新 Pod，再删除旧 Pod；节点资源不够时，新 Pod 会 `Pending`，事件里会看到：

```text
0/1 nodes are available: 1 Insufficient cpu
```

测试环境可以把 Deployment 更新策略改成 `Recreate`：先停旧 Pod，再起新 Pod。这样会短暂停服，但更适合低配单节点。

在 CloudShell 执行：

```bash
kubectl patch deployment backend -n acvp-cloud --type='json' -p='[
  {"op":"replace","path":"/spec/strategy","value":{"type":"Recreate"}}
]'

kubectl patch deployment frontend -n acvp-cloud --type='json' -p='[
  {"op":"replace","path":"/spec/strategy","value":{"type":"Recreate"}}
]'
```

如果只是临时处理一次资源不足，也可以先缩容再恢复：

```bash
kubectl scale deployment backend -n acvp-cloud --replicas=0
kubectl scale deployment frontend -n acvp-cloud --replicas=0
kubectl scale deployment backend -n acvp-cloud --replicas=1
kubectl scale deployment frontend -n acvp-cloud --replicas=1
```
## 8. ConfigMap 和 Secret 配置

非敏感配置放 ConfigMap：

```bash
kubectl create configmap acvp-cloud-config \
  -n acvp-cloud \
  --from-literal=OBS_URL="https://test-acvp-cloud.obs.cn-east-3.myhuaweicloud.com" \
  --from-literal=CORS_ORIGINS='["*"]' \
  --from-literal=LOG_LEVEL="INFO" \
  --from-literal=HUAWEI_IAM_DEMO="true" \
  --dry-run=client -o yaml | kubectl apply -f -
```

敏感配置放 Secret：

```bash
kubectl create secret generic acvp-cloud-secret \
  -n acvp-cloud \
  --from-literal=HW_AK="替换为测试 IAM 用户 AK" \
  --from-literal=HW_SK="替换为测试 IAM 用户 SK" \
  --from-literal=JWT_SECRET="替换为长随机字符串" \
  --dry-run=client -o yaml | kubectl apply -f -
```

配置变更后重启后端：

```bash
kubectl rollout restart deployment backend -n acvp-cloud
kubectl rollout status deployment/backend -n acvp-cloud
```

## 9. 不用时如何省钱

只停应用 Pod：

```bash
kubectl scale deployment backend -n acvp-cloud --replicas=0
kubectl scale deployment frontend -n acvp-cloud --replicas=0
```

恢复应用 Pod：

```bash
kubectl scale deployment backend -n acvp-cloud --replicas=1
kubectl scale deployment frontend -n acvp-cloud --replicas=1
```

注意：缩容 Deployment 只停止应用容器，不会停止 CCE 节点、云硬盘、OBS、ELB、EIP、NAT 等资源计费。

长时间不用时，应在华为云控制台检查并处理：

- CCE 工作节点是否仍在计费。
- 是否存在 ELB / EIP / NAT。
- 是否存在运行中的 ModelArts 训练任务。
- EVS 云硬盘和 OBS 是否仍保留数据。

测试阶段尽量避免长期保留公网 ELB、EIP、NAT。

## 10. 快速排错表

| 现象 | 含义 | 处理 |
|---|---|---|
| `localhost:8080 refused` | 当前终端没有 kubeconfig | 重新把 CCE kubeconfig 写入 `~/.kube/config` |
| `context deadline exceeded` | 本地到 CCE API Server 网络不通 | 用 CloudShell，或临时开启 API Server 公网访问 |
| `ImagePullBackOff` | CCE 拉不到镜像 | 检查 SWR 镜像、tag、拉取密钥 |
| `Authenticate Error - Get user token error` | SWR 登录过期或错误 | 重新在 SWR 控制台生成登录命令并执行 |
| `CrashLoopBackOff` | 容器启动后崩溃 | 查看 `kubectl logs`，重点看环境变量、数据库、OBS 配置 |
| `frontend/backend Running 1/1` | Pod 正常运行 | 继续测 Service 和接口 |
| OBS 有文件但页面失败 | 后端上传成功但预览/预签名失败 | 看后端日志和 OBS URL/AK/SK 配置 |

## 11. 日常操作顺序

CloudShell 唤醒：

```text
检查 current-context -> 如丢失则重写 kubeconfig -> get nodes -> get pods
```

代码更新：

```text
本地修改代码 -> docker login SWR -> buildx push backend/frontend -> rollout restart -> get pods -> curl /health
```

配置更新：

```text
更新 ConfigMap/Secret -> rollout restart backend -> 查看日志 -> 验证接口
```
