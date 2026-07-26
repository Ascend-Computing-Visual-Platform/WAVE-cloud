# WAVE-cloud on Huawei Cloud CCE

This directory deploys the production image built by `deploy/Dockerfile` to a
Huawei Cloud CCE cluster in `cn-east-3` (Shanghai).

## Prerequisites

- A running CCE cluster and worker node with the Everest add-on.
- `kubectl` configured for the target CCE cluster.
- A private SWR organization.
- A GaussDB for MySQL database reachable from the CCE VPC.
- OBS buckets for datasets and artifacts.
- An existing dedicated ELB when public access is required.

## 1. Build and push the image

Replace `SWR_NAMESPACE` and `IMAGE_TAG` with real values:

```bash
docker build -f deploy/Dockerfile -t acvp-cloud:IMAGE_TAG .
docker tag acvp-cloud:IMAGE_TAG \
  swr.cn-east-3.myhuaweicloud.com/SWR_NAMESPACE/acvp-cloud:IMAGE_TAG
docker push \
  swr.cn-east-3.myhuaweicloud.com/SWR_NAMESPACE/acvp-cloud:IMAGE_TAG
```

Generate the Docker login command from the SWR console before pushing.

Update the image in `deployment.yaml` after the push.

## 2. Create the application secret

Do not apply or commit `secret.example.yaml` with real credentials. Prefer
creating the Secret directly:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl -n wave-cloud create secret generic wave-cloud-secret \
  --from-literal=JWT_SECRET='REPLACE_LONG_RANDOM_VALUE' \
  --from-literal=DATABASE_URL='mysql+pymysql://USER:URL_ENCODED_PASSWORD@GAUSSDB_HOST:3306/wave_cloud?charset=utf8mb4' \
  --from-literal=JOB_AGENT_SECRET='REPLACE_DIFFERENT_RANDOM_VALUE' \
  --from-literal=HW_AK='REPLACE_AK' \
  --from-literal=HW_SK='REPLACE_SK' \
  --from-literal=HUAWEI_OBS_DATA_BUCKET='REPLACE_DATA_BUCKET' \
  --from-literal=HUAWEI_OBS_ARTIFACT_BUCKET='REPLACE_ARTIFACT_BUCKET' \
  --from-literal=MODELARTS_PROJECT_ID='REPLACE_PROJECT_ID' \
  --from-literal=HUAWEI_MODELARTS_WORKSPACE_ID='REPLACE_WORKSPACE_ID' \
  --from-literal=SWR_NAMESPACE='REPLACE_NAMESPACE'
```

URL-encode special characters in the database password.

## 3. Deploy

Ensure all `REPLACE_*` values in `deployment.yaml` have been replaced, then:

```bash
kubectl apply -k k8s/
kubectl -n wave-cloud rollout status deployment/wave-cloud
kubectl -n wave-cloud get pods,svc,pvc
kubectl -n wave-cloud logs deployment/wave-cloud
```

The internal service is named `wave-cloud` and listens on port 80. The
container listens on port 5000.

## 4. Public access through ELB

Copy `service-loadbalancer.example.yaml`, set the existing dedicated ELB ID,
and apply it:

```bash
cp k8s/service-loadbalancer.example.yaml /tmp/wave-cloud-public.yaml
# Edit REPLACE_ELB_ID in the temporary file.
kubectl apply -f /tmp/wave-cloud-public.yaml
kubectl -n wave-cloud get service wave-cloud-public
```

Configure the HTTPS certificate and listener on ELB, then point the application
domain to the ELB public address. WebSocket/Socket.IO traffic must be allowed.

## Operational notes

- The deployment intentionally uses one replica because the current image uses
  a single Gunicorn worker and mounts one ReadWriteOnce EVS volume.
- Application data is mounted at `/app/backend/data`.
- Use GaussDB instead of the default SQLite database in production.
- Store datasets and model artifacts in OBS.
- Before scaling past one replica, externalize shared state and confirm
  Socket.IO session behavior.
- `HUAWEI_IAM_DEMO` is disabled and must remain disabled in production.
