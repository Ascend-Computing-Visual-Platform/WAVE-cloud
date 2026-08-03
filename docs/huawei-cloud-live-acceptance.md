# Huawei Cloud CCE/OBS live acceptance

This procedure validates real Huawei Cloud access without committing or
printing AK/SK values.

## 1. Configure secrets locally

Create or update the repository-root `.env`. The file is ignored by Git.

```dotenv
CREDENTIAL_ENCRYPTION_KEY=<Fernet key>
HW_AK=<IAM access key>
HW_SK=<IAM secret key>
HW_REGION=cn-east-3
OBS_URL=https://<bucket>.obs.cn-east-3.myhuaweicloud.com

HUAWEI_PROJECT_ID=<project id>
CCE_CLUSTER_ID=<cluster id>
CCE_ENDPOINT=https://cce.cn-east-3.myhuaweicloud.com
CCE_NAMESPACE=acvp-cloud
```

Generate only the local database encryption key with:

```powershell
.\backend\.venv\Scripts\python.exe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Create the IAM AK/SK in Huawei Cloud IAM and grant only the required OBS bucket
and CCE read permissions. Do not paste these values into chat, screenshots,
issues, CI logs, or Markdown files.

## 2. Run direct acceptance

```powershell
.\backend\.venv\Scripts\python.exe scripts\verify_huawei_cloud.py
.\backend\.venv\Scripts\python.exe scripts\verify_huawei_cloud.py --require-live
```

`--require-live` exits with code 2 unless both OBS and CCE are configured and
reachable. Output contains bucket, endpoint host, cluster ID/name, and phase;
it never contains AK/SK.

## 3. Configure a user's OBS credentials through the API

Authenticated endpoints are available under both `/api` and `/api/v1`:

```text
GET    /deploy/cloud/credentials/obs
PUT    /deploy/cloud/credentials/obs
DELETE /deploy/cloud/credentials/obs
POST   /deploy/cloud/obs/verify
GET    /deploy/cloud/cce/status
POST   /deploy/cloud/cce/verify
```

The PUT body accepts `access_key`, `secret_key`, `obs_url`, and `verify`. The
default `verify=true` checks real bucket access before saving. AK/SK are Fernet
encrypted in `user_cloud_credentials` and are never returned by the API.

## 4. CCE deployment secrets

For CCE, inject `HW_AK`, `HW_SK`, `JWT_SECRET`, and
`CREDENTIAL_ENCRYPTION_KEY` through a Kubernetes Secret. Put OBS/CCE endpoints,
project ID, cluster ID, region, and namespace in a ConfigMap. Never place real
values in `k8s/secret.example.yaml`.

## Acceptance result

Acceptance is complete only when:

1. OBS reports `configured=true` and `reachable=true`.
2. CCE reports `configured=true`, `reachable=true`, and a healthy cluster phase.
3. The authenticated API returns the same safe metadata.
4. `.env` and Kubernetes Secret values remain absent from Git history.
