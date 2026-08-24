# CCE / SWR / OBS 云端测试接手指南

> **历史/专项测试环境参考**：本文用于早期 CCE/SWR 测试环境接手，不代表 2026-08-24 的公开 WAVE-cloud 生产拓扑或当前 release 流程。当前部署状态先看 [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md)；项目完成度看 [project-progress.md](project-progress.md)。文中的旧公网 IP、NodePort、镜像标签和资源状态只作排障参考。

这份文档给**已经能本地开发、但不负责测试部署**的同学使用。它不是从零购买 CCE、OBS、SWR 的教程，而是说明：在项目已有云端测试环境的前提下，如何把自己的代码更新到云端、如何验证系统、如何临时开放外部访问，以及不用时如何收尾省钱。

当前项目的云端测试链路是：本地构建镜像 -> 推送到华为云 SWR -> CCE 拉取新镜像并运行 -> 数据集文件保存到 OBS -> 需要外部访问时临时绑定 EIP。

## 一、先知道现有环境长什么样

```text
本地电脑 / WSL
  |
  | 构建并推送 Docker 镜像
  v
SWR 镜像仓库
  |
  | CCE 拉取镜像
  v
CCE 集群 / namespace: acvp-cloud
  |
  +-- backend Deployment  -> backend-service:5000
  +-- frontend Deployment -> frontend-service:5173
  +-- backend Service
  +-- frontend Service
  +-- ConfigMap           -> 非敏感配置
  +-- Secret              -> 密钥、测试账号、OBS AK/SK
  |
  | 数据集上传
  v
OBS 桶
```

几个东西的作用：

- **本地电脑 / WSL**：写代码、跑本地测试、构建镜像、推送镜像。
- **SWR**：华为云镜像仓库，保存后端和前端镜像。
- **CCE**：运行后端和前端容器的 Kubernetes 集群。
- **CloudShell**：华为云网页里的命令行，适合执行 `kubectl` 管理 CCE。
- **OBS**：保存项目上传的数据集文件。
- **EIP**：临时公网入口，只在需要别人访问或演示时开启，不用时释放。

## 二、接手前需要拿到的信息

接手云端测试的人不需要重新建 CCE、OBS、SWR，但要确认这些信息：

```text
CCE 集群名：已有集群
命名空间：acvp-cloud
SWR 区域：cn-east-3
SWR 组织：acvp-cloud
后端镜像：swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-backend:<tag>
前端镜像：swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-frontend:<tag>
OBS 桶访问域名：https://example-bucket.obs.cn-east-3.myhuaweicloud.com
测试账号：由 Secret 中 SHARED_TEST_USERNAME / SHARED_TEST_PASSWORD 控制
```

敏感信息不要写进普通文档和 Git：

```text
HW_AK
HW_SK
JWT_SECRET
CREDENTIAL_ENCRYPTION_KEY
SHARED_TEST_PASSWORD
```

注意：`HW_AK`、`HW_SK`、`OBS_URL` 必须是一套。也就是这个 AK/SK 对应的 IAM 用户必须有访问当前 OBS 桶的权限。

## 三、日常接手测试流程

### 1. 本地确认代码可用

在本地先做最基本确认，再上云：

```bash
docker compose up --build
```

本地访问：

```text
前端：http://127.0.0.1:5173
后端健康检查：http://127.0.0.1:5000/health
```

如果只是改文档，不需要上云。如果改了后端、前端、依赖、Dockerfile、环境变量读取逻辑，就需要重新走镜像更新流程。

### 2. 登录 SWR

在华为云控制台进入：

```text
容器镜像服务 SWR -> 我的镜像 -> 客户端上传 -> 生成登录指令
```

把生成的 `docker login ...` 命令复制到本地 WSL 执行。

如果推送时报：

```text
Authenticate Error - Get user token error
```

说明 SWR 登录过期或登录命令不对，重新生成登录指令再登录。

### 3. 给本次更新起一个镜像标签

不要长期只用 `dev`，否则容易看不出来云端到底跑的是哪次代码。建议每次更新用清晰标签：

```text
obs-fix-v1
workflow-dataset-v2
login-config-v1
20260801-backend
20260801-frontend
```

下面命令里的 `<新标签>` 替换成你自己的标签。

### 4. 构建并推送后端镜像

在项目根目录执行：

```bash
docker buildx build --provenance=false --sbom=false \
  -f backend/Dockerfile \
  -t swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-backend:<新标签> \
  --push .
```

### 5. 构建并推送前端镜像

```bash
docker buildx build --provenance=false --sbom=false \
  -f frontend/Dockerfile \
  -t swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-frontend:<新标签> \
  --push .
```

`--provenance=false --sbom=false` 是为了避免 SWR 在部分场景下报 `Invalid image, fail to parse manifest.json`。

## 四、把新镜像更新到 CCE

这一步推荐在华为云 **CloudShell** 里执行。

### 1. 确认 CloudShell 已连接 CCE

```bash
kubectl config current-context
kubectl get nodes
kubectl get pods -n acvp-cloud
```

正常时能看到节点和 `backend`、`frontend` Pod。

如果报：

```text
The connection to the server localhost:8080 was refused
```

说明当前 CloudShell 没有正确的 kubeconfig。回到 CCE 集群页面，打开 kubectl 配置，重新保存到 CloudShell 的：

```text
~/.kube/config
```

如果本地 WSL 报 `context deadline exceeded`，优先换 CloudShell 操作。

### 2. 更新后端

```bash
kubectl set image deployment/backend \
  backend=swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-backend:<新标签> \
  -n acvp-cloud

kubectl rollout status deployment/backend -n acvp-cloud
```

确认当前后端镜像：

```bash
kubectl get deployment backend -n acvp-cloud \
  -o jsonpath='{.spec.template.spec.containers[0].image}'
echo
```

### 3. 更新前端

```bash
kubectl set image deployment/frontend \
  frontend=swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-frontend:<新标签> \
  -n acvp-cloud

kubectl rollout status deployment/frontend -n acvp-cloud
```

确认当前前端镜像：

```bash
kubectl get deployment frontend -n acvp-cloud \
  -o jsonpath='{.spec.template.spec.containers[0].image}'
echo
```

### 4. 单节点 Pending 的处理

当前测试集群通常只有一个节点。如果更新时新旧 Pod 同时占资源，可能出现：

```text
0/1 nodes are available: 1 Insufficient cpu
```

可以把 Deployment 更新策略改成 `Recreate`，意思是：更新时先停旧容器，再启动新容器，省资源，但中间会短暂不可用。

```bash
kubectl patch deployment backend -n acvp-cloud --type='json' \
  -p='[{"op":"replace","path":"/spec/strategy","value":{"type":"Recreate"}}]'

kubectl patch deployment frontend -n acvp-cloud --type='json' \
  -p='[{"op":"replace","path":"/spec/strategy","value":{"type":"Recreate"}}]'
```

## 五、验证云端系统是否正常

### 1. 看 Pod

```bash
kubectl get pods -n acvp-cloud
```

正常状态类似：

```text
backend-xxx    1/1   Running
frontend-xxx   1/1   Running
```

### 2. 看 Service

```bash
kubectl get svc -n acvp-cloud
```

常见结果：

```text
backend-service    ClusterIP   ...   5000/TCP
frontend-service   NodePort    ...   5173:30191/TCP
```

其中 `30191` 是 NodePort，外部访问时会用到。

### 3. 在集群内部测后端

```bash
kubectl run curl-test -n acvp-cloud --rm -it \
  --image=curlimages/curl --restart=Never -- \
  curl http://backend-service:5000/health
```

看到下面结果说明后端正常：

```json
{"ok": true}
```

### 4. 登录测试

如果前端能打开，但 `tester` 登录失败，优先检查后端是否读取到了 Secret：

```bash
kubectl get secret acvp-cloud-secret -n acvp-cloud \
  -o jsonpath='{.data.SHARED_TEST_USERNAME}' | base64 -d
echo

kubectl get secret acvp-cloud-secret -n acvp-cloud \
  -o jsonpath='{.data.SHARED_TEST_PASSWORD}' | base64 -d
echo
```

再确认后端 Deployment 引用了 ConfigMap 和 Secret：

```bash
kubectl get deployment backend -n acvp-cloud -o yaml | grep -A 8 envFrom
```

如果刚改过 Secret，需要重启后端：

```bash
kubectl rollout restart deployment backend -n acvp-cloud
kubectl rollout status deployment/backend -n acvp-cloud
```

## 六、修改云端配置时怎么做

### 1. 改非敏感配置：ConfigMap

例如改 OBS 地址、CORS、日志级别，用 ConfigMap。

CloudShell 如果没有仓库文件，可以直接建临时文件：

```bash
mkdir -p ~/k8s

cat > ~/k8s/configmap.yaml <<'EOF'
apiVersion: v1
kind: ConfigMap
metadata:
  name: acvp-cloud-config
  namespace: acvp-cloud
data:
  OBS_URL: "https://example-bucket.obs.cn-east-3.myhuaweicloud.com"
  CORS_ORIGINS: '["*"]'
  LOG_LEVEL: "INFO"
  HUAWEI_IAM_DEMO: "true"
EOF

kubectl apply -f ~/k8s/configmap.yaml
```

改完后重启会读取配置的服务。通常后端需要重启：

```bash
kubectl rollout restart deployment backend -n acvp-cloud
```

### 2. 改敏感配置：Secret

例如测试账号密码、JWT、AK/SK、加密密钥，用 Secret。

```bash
mkdir -p ~/k8s

cat > ~/k8s/secret.yaml <<'EOF'
apiVersion: v1
kind: Secret
metadata:
  name: acvp-cloud-secret
  namespace: acvp-cloud
type: Opaque
stringData:
  JWT_SECRET: "<长期保留的 JWT 密钥>"
  SHARED_TEST_USERNAME: "tester"
  SHARED_TEST_PASSWORD: "<测试账号密码>"
  SHARED_TEST_DISPLAY_NAME: "共享测试账号"
  CREDENTIAL_ENCRYPTION_KEY: "<长期保留的加密密钥>"
  HW_AK: "<OBS 对应 IAM 用户 AK>"
  HW_SK: "<OBS 对应 IAM 用户 SK>"
EOF

kubectl apply -f ~/k8s/secret.yaml
kubectl rollout restart deployment backend -n acvp-cloud
```

不要把真实 `secret.yaml` 提交到 Git。

## 七、外部访问怎么开

临时外部访问推荐用：

```text
EIP + CCE 节点 + frontend NodePort
```

### 1. 确认前端 NodePort

```bash
kubectl get svc frontend-service -n acvp-cloud
```

如果看到：

```text
5173:30191/TCP
```

外部访问端口就是 `30191`。

### 2. 购买并绑定 EIP

华为云控制台进入：

```text
网络控制台 -> 弹性公网 IP -> 购买弹性公网 IP
```

测试阶段建议：

```text
计费模式：按需计费
线路：全动态 BGP
公网带宽：按流量计费
带宽大小：够测试即可，例如 5 Mbit/s
```

购买后绑定到 CCE 节点对应的云服务器。

### 3. 配安全组规则

进入节点关联的安全组，添加入方向规则：

```text
协议：TCP
端口：前端 NodePort，例如 30191
源地址：临时测试可用 0.0.0.0/0，正式或长期使用应限制为指定 IP
```

然后浏览器访问：

```text
http://<EIP>:<NodePort>
```

例如：

```text
http://203.0.113.10:30191
```

## 八、不同更新场景怎么选

### 只改后端代码

```text
本地测试 -> 构建后端镜像 -> 推 SWR -> kubectl set image backend -> 验证 /health 和页面功能
```

### 只改前端代码

```text
本地测试 -> 构建前端镜像 -> 推 SWR -> kubectl set image frontend -> 刷新页面验证
```

### 前后端都改

```text
本地测试 -> 分别构建后端/前端镜像 -> 都推 SWR -> 先更新后端再更新前端 -> 验证完整流程
```

### 只改 OBS 地址、测试账号、AK/SK

```text
改 ConfigMap 或 Secret -> kubectl apply -> rollout restart backend -> 验证登录和上传
```

### 只开外部访问

```text
确认 Pod 正常 -> 购买/绑定 EIP -> 放通 NodePort -> 浏览器访问
```

不需要重新构建镜像。

## 九、不用时怎么省钱

临时测试结束后，建议按这个顺序收尾：

### 1. 关闭工作负载

如果短时间不用系统：

```bash
kubectl scale deployment backend -n acvp-cloud --replicas=0
kubectl scale deployment frontend -n acvp-cloud --replicas=0
```

恢复时：

```bash
kubectl scale deployment backend -n acvp-cloud --replicas=1
kubectl scale deployment frontend -n acvp-cloud --replicas=1
```

### 2. 解绑并释放 EIP

EIP 不用时要处理，否则会继续产生费用：

```text
网络控制台 -> 弹性公网 IP -> 找到当前 EIP -> 解绑 -> 释放
```

如果只是暂时不用公网，但后面还要继续测试，也至少先解绑或确认费用策略。

### 3. 不建议随便删这些

不要随便删除：

```text
CCE 集群
SWR 组织
OBS 桶
Secret / ConfigMap
```

除非确认所有人都不用。测试同学日常一般只需要停工作负载、释放 EIP。

## 十、常见问题

### 1. CloudShell 里 `k8s/configmap.yaml does not exist`

说明 CloudShell 当前目录没有项目仓库文件。可以用本文的 `cat > ~/k8s/configmap.yaml` 方式临时创建，也可以把仓库克隆到 CloudShell。

如果已经 `cd ~/k8s`，就执行：

```bash
kubectl apply -f configmap.yaml
```

不要再写 `k8s/configmap.yaml`。

### 2. 云端还是旧代码

按顺序检查：

```bash
kubectl get deployment backend -n acvp-cloud -o jsonpath='{.spec.template.spec.containers[0].image}'
echo
kubectl get deployment frontend -n acvp-cloud -o jsonpath='{.spec.template.spec.containers[0].image}'
echo
```

如果还是旧 tag，说明没有 `kubectl set image` 成功。

如果 tag 是新的但页面像旧的，可能是浏览器缓存，先强制刷新，或确认前端镜像是否真的重新构建并推送成功。

### 3. Pod 是 Pending

看事件：

```bash
kubectl describe pod <pod-name> -n acvp-cloud
```

如果是 `Insufficient cpu`，通常是单节点资源不够，可以使用 `Recreate` 策略，或先手动缩容旧 Pod。

### 4. Pod 是 ImagePullBackOff

通常是镜像地址、tag、SWR 权限或镜像拉取密钥问题。检查：

```bash
kubectl describe pod <pod-name> -n acvp-cloud
```

确认镜像是否存在于 SWR，Deployment 中的镜像地址是否写对。

### 5. OBS 上传后页面显示失败

先确认 OBS 桶里是否已经有文件。如果 OBS 有文件但页面失败，多半是后端预签名、返回格式或前端显示链路问题。查看后端日志：

```bash
kubectl logs deployment/backend -n acvp-cloud --tail=200
```

### 6. 本地 WSL 不能连 CCE

如果本地执行 `kubectl get nodes` 报超时，但 CloudShell 正常，说明本地访问 CCE API 网络不通。测试部署优先使用 CloudShell，不必纠结本地 kubectl。

## 十一、日常最快检查命令

```bash
kubectl get pods -n acvp-cloud
kubectl get svc -n acvp-cloud
kubectl get deployment backend -n acvp-cloud -o jsonpath='{.spec.template.spec.containers[0].image}' && echo
kubectl get deployment frontend -n acvp-cloud -o jsonpath='{.spec.template.spec.containers[0].image}' && echo
kubectl run curl-test -n acvp-cloud --rm -it --image=curlimages/curl --restart=Never -- curl http://backend-service:5000/health
```
