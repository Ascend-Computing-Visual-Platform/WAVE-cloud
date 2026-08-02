# Kubernetes Manifests

这个目录保存项目部署到 CCE / Kubernetes 时用到的配置模板。

如果你只是接手已有云端测试环境，不需要从头创建所有云资源。完整接手流程请看：

```text
docs/cce-swr-deploy-guide.md
```

## 当前云端测试结构

```text
namespace: acvp-cloud
  |
  +-- backend Deployment
  +-- frontend Deployment
  +-- backend Service
  +-- frontend Service
  +-- ConfigMap
  +-- Secret
```

其中：

- 后端镜像来自 SWR：`swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-backend:<tag>`。
- 前端镜像来自 SWR：`swr.cn-east-3.myhuaweicloud.com/acvp-cloud/acvp-cloud-frontend:<tag>`。
- 数据集文件保存到 OBS。
- 临时外部访问使用 `EIP + CCE 节点 + frontend NodePort`。

## 接手同学通常要做什么

一般只需要做这些：

```text
1. 本地确认代码可运行
2. 构建后端/前端镜像
3. 推送镜像到 SWR
4. 在 CloudShell 中 kubectl set image 更新 Deployment
5. 验证 Pod、Service、后端 /health 和页面功能
6. 需要外部访问时临时绑定 EIP
7. 测试结束后缩容工作负载并释放 EIP
```

不需要重复创建 CCE 集群、SWR 组织、OBS 桶，除非团队明确要新建一套环境。

## 不要提交真实密钥

下面这些内容只能放在 `.env`、CloudShell 临时文件或 Kubernetes Secret 中，不要提交到 Git：

- `HW_AK`
- `HW_SK`
- `JWT_SECRET`
- `CREDENTIAL_ENCRYPTION_KEY`
- 测试账号密码

如果需要给其他人示例，请使用 `secret.example.yaml` 这类占位文件。

## 常用命令

查看资源：

```bash
kubectl get pods -n acvp-cloud
kubectl get svc -n acvp-cloud
kubectl get configmap -n acvp-cloud
kubectl get secret -n acvp-cloud
```

查看当前镜像：

```bash
kubectl get deployment backend -n acvp-cloud -o jsonpath='{.spec.template.spec.containers[0].image}' && echo
kubectl get deployment frontend -n acvp-cloud -o jsonpath='{.spec.template.spec.containers[0].image}' && echo
```

更新镜像：

```bash
kubectl set image deployment/backend backend=<新的后端镜像> -n acvp-cloud
kubectl set image deployment/frontend frontend=<新的前端镜像> -n acvp-cloud
```

如果是在华为云 CloudShell 中操作，要注意 CloudShell 默认没有本地仓库文件。可以手动创建 `~/k8s/*.yaml`，也可以把仓库克隆到 CloudShell 后再执行 `kubectl apply -f`。
