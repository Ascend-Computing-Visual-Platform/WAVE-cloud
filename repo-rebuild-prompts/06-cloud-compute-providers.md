# Prompt 06 — Cloud Compute Providers

> **Role:** Build the cloud compute integration layer: the provider registry + base
> contract, **AutoDL** (real closed loop), **Huawei ModelArts** (real closed loop),
> **OBS** storage client + presigning, **CCE** readiness stub, **Aliyun PAI** adapter
> (honest: NOT verified end-to-end — labeled), compute market (SKUs/quote/cost
> estimates), billing ledger + mock/dev grants, SSH remote exec, and the provider
> glue for compute sessions. Follow `00-global-conventions.md`.
> **Needs from 01–05:** Settings (all `hw_*`, `autodl_*`, `aliyun_*`, `modelarts_*`,
> `swr_*`, `functiongraph_*`, `codearts_*`), models (`ComputeSession`, `BillingAccount`,
> `BillingLedger`, `PrepaidPack`, `Invoice`, `UserCloudCredential`, `TrainingJob`,
> `ModelFile`), `TrainingJob`/`jobs.py` contracts, TaskSpec semantics, artifact
> integrity, `permission_resolver`, realtime emitters. **Exports to:** 05 (sync
> worker), 07 (cloud/STS helpers, SWR), 09 (agent `training_prepare/status`),
> 10 (compute UI panels).

## 1. Deliverables

```
backend/app/
  services/compute_providers/base.py            Provider protocol (readiness/quote/submit/status/logs/stop/artifacts)
  services/compute_providers/provider_registry.py  registry + get_provider(mode)
  services/compute_providers/autodl.py          AutoDL REST client (api.autodl.com)
  services/compute_providers/autodl_provider.py provider impl
  services/compute_providers/huawei_modelarts.py  ModelArts provider impl
  services/compute_providers/huawei_billing.py  BSS balance query
  services/compute_providers/aliyun_pai.py      PAI DLC adapter (unverified — labeled)
  services/compute_providers/dry_run.py         dry-run provider (simulation labeling)
  services/compute_providers/live_preflight.py  preflight checks before real submit
  services/compute_providers/remote_exec.py     paramiko SSH executor (AutoDL instances)
  services/autodl_project_training.py           dataset materialization + SSH training orchestration
  services/modelarts_project_training.py        ModelArts job orchestration (OBS code/data/artifacts)
  services/aliyun_project_training.py           PAI orchestration (unverified)
  services/huawei_cloud.py                      Huawei Cloud signed HTTP client
  services/huawei_signed_http.py                SigV4-style request signing
  services/obs.py                               OBS bucket client: configured/upload/presign/head
  services/huawei_cce.py                        CCE readiness stub ({"ready": False, "reason": "..."})
  services/codearts.py                          CodeArts repo client (tokens)
  services/compute_market.py                    ComputeSku catalog, quote_compute, estimate_runtime_plan
  services/billing.py                           ledger entries, mock/dev grants, invoice stubs
  services/graceful.py                          dependency status tracker (used by /health)
  routers/compute.py                            /api/v1/compute/* (full surface below)
  tools/modelarts_yolo_train.py, tools/aliyun_yolo_train.py, tools/modelarts_smoke_train.py
  tests/test_cloud_adapters.py, test_compute_market_api.py, test_compute_market_catalog.py,
       test_autodl_project_training.py, test_modelarts_project_training.py,
       test_aliyun_project_training.py, test_huawei_billing.py, test_huawei_cloud.py,
       test_obs_service.py, test_obs_url.py, test_presign_fallback.py, test_default_obs_credentials.py
```

## 2. Provider contract (`base.py` + `provider_registry.py`)

```python
class ComputeProvider(Protocol):
    name: str                       # "autodl" | "huawei_modelarts" | "aliyun_pai" | "dry_run" | "local_gpu_agent"
    def readiness(self) -> dict     # {"ready": bool, "reason": str, "mode": "real"|"simulation"}
    def quote(self, task_spec) -> dict            # price estimate (cents/hour, currency)
    def submit(self, job, dataset_uri) -> dict    # create remote resource, return session/remote id
    def status(self, remote_id) -> dict           # {"status": queued|running|succeeded|failed, ...}
    def logs(self, remote_id, tail=None) -> list[str]
    def stop(self, remote_id) -> dict
    def artifacts(self, remote_id) -> list[dict]  # [{path, size_bytes, sha256}]
```
- `provider_registry.get_provider(name) -> ComputeProvider`; `list_providers()` returns
  readiness for ALL (UI renders provider status page).
- `wave_compute_provider_mode`: `"simulation"` (default) wraps real providers in
  `dry_run` behavior for destructive/paid ops unless the specific real flag is set
  (`autodl_enable_real_create`, `modelarts_project_training_enabled`); every
  response carries `"mode": "real"|"simulation"`. NEVER report simulation as real.

## 3. AutoDL (real closed loop — reproduce the working flow)

- Client (`autodl.py`, base `autodl_api_base=https://api.autodl.com`, bearer
  `autodl_token`):
  - wallet balance, instance list, private image list, instance status/snapshot,
    power-on/power-off/release, SSH info (host/port/user, key material).
- Provider (`autodl_provider.py`) training flow:
  1. `readiness`: token present + mode flag.
  2. `submit(job)`: create instance (image `autodl_image_uuid` / region from
     `autodl_default_data_centers`), wait for running (`autodl_lifecycle_wait_seconds=300`),
     upload dataset via SSH (`remote_exec`, `autodl_ssh_wait_seconds=300`), start
     training command (see §6), auto power-off after training when
     `autodl_auto_power_off_after_training=true`.
  3. `status/logs`: poll instance + training log tail (bounded, `training_logs`).
  4. `artifacts`: download `artifact_manifest.json` + listed files (sha256-verified via
     `artifact_integrity`), store as ModelFile rows (07) / job artifacts.
  5. `stop`: power-off + release instance (Tier-3 — NOT exposed to agent tools).
- `autodl_project_training.py` — `_materialize_platform_dataset()`: version snapshot →
  YOLO layout (train/valid/test + labels in normalized class order + data.yaml), size
  caps (`autodl_max_dataset_images=100`, `autodl_max_dataset_bytes=256MB`), annotation
  parsing via `_rectangle_boxes` (both box formats), requires dataset
  `status=="completed"` + valid annotation_json. `prepare_autodl_yolo_dataset` /
  `prepare_autodl_training_dataset` shared with local agent path. Classification
  requires `dataset.local_path` pointing at a server-accessible ImageFolder root —
  raises `AutoDLProjectTrainingError` otherwise.
- Tools: `tools/modelarts_yolo_train.py`/`aliyun_yolo_train.py` are the remote-entry
  scripts uploaded with the dataset; keep them dependency-light (ultralytics + yaml).

## 4. Huawei ModelArts (real closed loop)

- `huawei_cloud.py` + `huawei_signed_http.py`: SigV4-style HMAC-SHA256 signing of
  Huawei Cloud REST calls using `hw_ak/hw_sk`; endpoints from settings
  (`modelarts_endpoint`, `huawei_modelarts_workspace_id`, `huawei_modelarts_pool_id`,
  `modelarts_flavor_id`, `modelarts_flavor_map` (flavor alias → real id map),
  `modelarts_engine_id`, `huawei_obs_code_uri`, `modelarts_boot_file`).
- `modelarts_project_training.py`: `create` (training job with OBS code URI, data
  bucket, artifact bucket — `huawei_obs_data_bucket`/`huawei_obs_artifact_bucket`),
  `status`, `logs`, `stop`, `artifacts` (download from OBS artifact bucket, verify
  manifest). Env: `MODELARTS_PROJECT_TRAINING_ENABLED` gate + readiness requiring
  AK/SK + project id + buckets.
- `huawei_billing.py`: BSS balance query (`huawei_bss_endpoint`, billing enabled flag)
  — real balance, shown labeled.
- `obs.py`: `obs_configured()`, `obs_bucket_name()`, `upload_bytes/upload_file`,
  `presign_get(key, expires=...)`, `head_object`, `list_prefix`; client from
  `esdk_obs_python` with `hw_ak/hw_sk/hw_region/obs_bucket`. Presign fallback for
  local dev: `presign_fallback` returns signed media-token URL via part 04 when OBS
  unconfigured (tests `test_presign_fallback.py`).
- `huawei_cce.py`: readiness stub — `{"ready": False, "reason": "CCE integration not deployed"}`.
- `codearts.py`: CodeArts repo metadata for train/repos binding (token encrypted).

## 5. Aliyun PAI (adapter exists, MUST stay labeled unverified)

- `aliyun_pai.py` uses `alibabacloud-pai-dlc20201203` + `oss2`; config `aliyun_*`.
- All flows implemented against the documented API but **no real end-to-end
  acceptance exists** — every readiness/status response includes
  `"verified": false, "note": "PAI adapter not end-to-end verified"`. Tests mock the
  SDK. Do NOT claim PAI works.

## 6. SSH remote exec (`remote_exec.py`)

`paramiko` wrapper: `ssh_run(host, port, user, key_pem, command, timeout, log_cb)`,
streaming stdout lines to `log_cb` (→ job logs), bounded output, `ssh_check(host,...)`
used by `/compute/ssh/check`. Used by AutoDL training orchestration.

## 7. Compute market & billing (`compute_market.py`, `billing.py`, `routers/compute.py`)

- `ComputeSku`: id, provider, name, gpu_type, vcpu, ram_gb, price_cents_per_hour,
  currency, region, stock, source (`"local_catalog"` — reference prices, explicitly
  NOT provider quotes). `list_skus(filters)`, `get_sku(id)`.
- `quote_compute(task_spec) -> QuoteOut`: SKU match on gpu_type, estimated hours from
  dataset size × epochs (heuristic, labeled `estimated`), total cents.
- `estimate_runtime_plan(task_spec) -> RuntimePlanOut`: provider, sku, hours, cost,
  assumptions.
- `routers/compute.py` surface (from 05 shell; full here):
  `GET /skus`, `GET /account`, `GET /providers/status`, `GET /autodl/wallet`,
  `GET /huawei/wallet`, `GET /autodl/instances`, `GET /autodl/images/private`,
  `GET /autodl/instances/{uuid}/status`, `GET /autodl/instances/{uuid}/snapshot`,
  `POST /autodl/instances/{uuid}/power-on|power-off|release`,
  `POST /account/dev-grant` (dev ledger credit, `compute_mock_grant_enabled` or dev),
  `POST /account/mock-grant` (labeled mock), `GET /account/ledger`,
  `POST /quote`, `POST /sessions`, `GET /sessions`, `GET /sessions/{id}`,
  `POST /sessions/{id}/artifacts/download`, `POST /sessions/{id}/artifacts/verify`,
  `POST /sessions/{id}/power-off|release|stop`, `GET /ssh/check`.
- `ComputeSession` lifecycle: created on provider submit (job link), status synced by
  05's sync worker, released on stop; ledger rows on every grant/charge (all labeled
  `source: simulation|provider`).
- `billing.py`: `record_ledger(db, account, amount_cents, kind, ref, source)`,
  `grant_dev_balance`, `grant_mock_balance`, invoice stubs (rows only, no PDFs/payment).
- `graceful.py`: `register_dependency(name, check_fn)`, `all_dependency_statuses()` —
  providers register readiness; `/health` consumes it (part 01).

## 8. Acceptance criteria

1. `GET /compute/providers/status` lists autodl/modelarts/aliyun_pai/dry_run with
   readiness; simulation mode never claims `"mode": "real"` unless the real flag is on.
2. AutoDL flow (mocked HTTP): submit → instance created → SSH upload → training
   command started → status poll → artifacts verified → release; auto power-off flag
   honored. Real-mode tests gated by `autodl_enable_real_create` (CI runs mocked).
3. ModelArts flow (mocked HTTP + signed requests): create/status/logs/stop/artifacts
   round-trip; signed request test vector matches (known AK/SK + canned payload).
4. OBS: upload/presign/head against a fake bucket client; `obs_configured()` false →
   presign fallback path returns media-token URL; no credentials leaked in URLs.
5. PAI adapter returns `verified: false` label in every response; SDK calls mocked.
6. Quote: yolo detect 640px, 1000 images, 1 GPU → sensible hours + cents; SKU source
   labeled `local_catalog`.
7. Ledger: dev-grant and mock-grant create labeled rows; ledger list paginated;
   `GET /compute/account` shows balance + source breakdown.
8. `pytest tests/test_cloud_adapters.py tests/test_compute_market_api.py
   tests/test_compute_market_catalog.py tests/test_autodl_project_training.py
   tests/test_modelarts_project_training.py tests/test_aliyun_project_training.py
   tests/test_huawei_billing.py tests/test_huawei_cloud.py tests/test_obs_service.py
   tests/test_obs_url.py tests/test_presign_fallback.py tests/test_default_obs_credentials.py -q` green.

## 9. Non-goals

- No payment gateway / real invoicing.
- No multi-region failover, no cost reconciliation engine (documented P0 gap).
- CCE stays a stub; do not implement Huawei CCE deployment in this part.
- Never expose AK/SK to the browser; STS helper (07) issues scoped temporary creds only.
