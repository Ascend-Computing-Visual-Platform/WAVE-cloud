# Prompt 07 — Model Serving & Marketplace

> **Role:** Build the model lifecycle + serving + marketplace layer: model file
> upload/listing (ModelFile), **ONNX model validation and real CPU inference**
> (single-machine closed loop: NMS, class names, input preprocessing), persistent
> **deployment services** with one-time API keys and per-key inference rate limits,
> cloud/STS helper contracts (SWR images, ModelArts jobs, FunctionGraph triggers),
> and the **Marketplace + community** MVP (assets, saves, imports, threads, replies).
> Follow `00-global-conventions.md`.
> **Needs from 01–06:** models (`ModelFile`, `DeploymentService`, `DeploymentApiKey`,
> `MarketplaceAsset`, `MarketplaceSave`, `CommunityThread`, `CommunityReply`,
> `TrainingJob`), storage/OBS, `artifact_integrity`, `permission_resolver`,
> `graceful` registry, providers (readiness for cloud helper endpoints), realtime.
> **Exports to:** 05 (checkpoint → ModelFile), 09 (agent tools `models_list/get`,
> `deployment_prepare/status`, `proposals_get`), 10 (Models + Deploy pages).

## 1. Deliverables

```
backend/app/
  routers/models.py                  /api/v1/models/*
  routers/deploy.py                  /api/v1/deploy/* (surface below)
  routers/marketplace.py             /api/v1/marketplace/* (surface below)
  services/model_deployment.py       ONNX validation + inference engine (CPU)
  services/deployment_application.py persistent service creation + public dicts
  services/resource_access.py        deployment resource scoping helpers
  tools/atlas_* (Ascend POC scripts) — optional; keep in tools/ as POC only
  tests/test_models.py, test_model_deployment_runtime.py, test_deployment_services.py,
       test_marketplace.py, test_detect_api.py (preview wiring), test_presign(→04)
```

## 2. Model files (`routers/models.py`)

| Endpoint | Behavior |
|---|---|
| `GET /models` | List (filters: project_id, family, task_type, source; paginated). |
| `POST /models` | Multipart upload (`.pt`/`.onnx`/`.torchscript`); computes sha256, size; stores via storage_local/OBS; `source` = `upload`|`training`|`marketplace`|`import`; validation: for `.onnx` run `validate_onnx_model` (below); for `.pt` YOLO weight name check per `_strip_checkpoint` semantics. |
| `GET /models/{model_id}` · `DELETE /models/{model_id}` | Detail (incl. serving status if linked to a service); delete removes files after no service references. |
| `GET /models/{model_id}/download` | Download (media token / presigned). |
| `GET /models/{model_id}/validate` | Re-run ONNX validation. |

## 3. ONNX serving engine (`services/model_deployment.py`)

- `validate_onnx_model(model) -> {ok, inputs: [{name, shape, dtype}], outputs: [...], classes: {...}}`
  — load with `onnxruntime.InferenceSession` (CPU providers), probe input/output meta,
  extract class names from metadata (e.g. `classes` custom metadata or YOLO names);
  fail with `DeploymentRuntimeError` when unloadable.
- `create_api_key() -> (plaintext, prefix, hash)`: plaintext `wave_` + 32 hex shown
  ONCE; store prefix + sha256 hash only. `api_key_matches(value, row)` constant-time.
- `run_inference(model, image_bytes, conf_threshold=0.25, iou_threshold=0.45) -> InferenceResult`:
  1. decode image (PIL), letterbox-resize to model input, normalize to float32 NCHW;
  2. session run; 3. parse outputs → raw boxes/scores/classes; 4. per-class NMS
     (`_iou`, `_nms`, `_restore_box`); 5. return
     `{boxes: [{label, confidence, x1,y1,x2,y2}], classes_used, latency_ms, model: {id, name}}`.
  - Session cache keyed by model id + `clear_model_cache(model_id=None)`.
  - `_parse_detection` handles YOLO output layouts (1×N×85 etc.);
    `_parse_output` for torchscript/classification outputs (`classify` → top-k labels).
- Honest bounds: single-machine CPU only; no GPU/Ascend/multi-instance serving
  (documented; `deployment_public_dict` includes `capabilities: ["cpu_onnx"]`).

## 4. Deployments (`routers/deploy.py` + `services/deployment_application.py`)

| Endpoint | Behavior |
|---|---|
| `GET /deploy/keys` · `POST /deploy/keys` · `DELETE /deploy/keys/{key_id}` | Deployment API key management (per service; scopes `inference`). |
| `GET /deploy/cloud/status` | Cloud serving readiness summary (SWR/ModelArts/FunctionGraph from 06 registry; labeled). |
| `POST /deploy/cloud/sts` | **STS helper:** issues short-lived scoped cloud credentials for uploads (user-scoped OBS upload proxy contract — validates job ownership, uses existing Bearer token; NEVER returns AK/SK; not a real AssumeRole). |
| `GET /deploy/cloud/modelarts/jobs` · `POST /deploy/cloud/modelarts/jobs` | ModelArts training job surface (06) for the Deploy page. |
| `GET /deploy/cloud/swr/images` · `POST /deploy/cloud/swr/images/verify` | SWR image list + verifiability check (labeled). |
| `POST /deploy/cloud/functiongraph/triggers` | FunctionGraph trigger helper (labeled; POC-grade). |
| `POST /deploy/services` | **Create persistent ONNX service:** `{name, model_id, project_id, config: {conf_threshold, iou_threshold, max_requests_per_minute}}`; validates model via `validate_onnx_model`; creates `DeploymentService(status="running")` + first API key (plaintext returned once); emits activity. Idempotent per (project, model, name). |
| `GET /deploy/services` · `GET /deploy/services/{id}` | List/detail (public dict: status, model, endpoint, key prefix, usage). |
| `POST /deploy/services/{id}/stop|start|restart` | Lifecycle (CPU runtime; stop releases session cache). |
| `POST /deploy/services/{id}/rotate-key` | New API key (old revoked; plaintext once). |
| `DELETE /deploy/services/{id}` | Delete service + keys (Tier-3, strict rate bucket). |
| `POST /deploy/services/{id}/test-inference` | Test with uploaded image → boxes JSON. |
| `POST /deploy/inference/{service_id}` | **Public inference:** auth by deployment API key (`X-API-Key` or `Authorization: Bearer <key>`); rate-limited via `rate_limit_inference_per_minute` bucket keyed by key hash; returns boxes JSON; 401 `invalid_api_key`, 429 `rate_limited`. |
| `POST /deploy/inference` | Same, service selected by `service_id` body (compat). |

- `deployment_application.py`: `create_persistent_onnx_service(...)` raises
  `DeploymentApplicationError` (409/422 mapping); `deployment_public_dict(service)` —
  NEVER includes key hashes or model storage paths.
- Inference failures (model reload error) → 503 `{"ok": false, "error": "model_unavailable"}`,
  service marked `degraded`; never fake results.

## 5. Marketplace & community (`routers/marketplace.py`)

| Endpoint | Behavior |
|---|---|
| `GET /marketplace/assets` · `GET /assets/mine` | Browse (kind/model/dataset/workflow filters, search, sort by downloads/created) / my assets. |
| `POST /marketplace/assets` | Create draft (payload_json: model ref, dataset ref, or workflow ref — must resolve to a real owned entity). |
| `PATCH /marketplace/assets/{id}` · `DELETE /assets/{id}` | Edit/delete (owner). |
| `POST /marketplace/assets/{id}/publish` | Publish (feature-gated `marketplace_publish` tier). |
| `POST /marketplace/assets/{id}/save` · `DELETE /assets/{id}/save` | Save/favorite (MarketplaceSave). |
| `POST /marketplace/assets/{id}/import` | Import asset → creates a copy in your workspace (model → ModelFile `source=marketplace`; dataset → new Dataset). |
| `GET/POST /marketplace/community/threads` · `GET/PATCH/DELETE /threads/{id}` · `POST /threads/{id}/replies` · `PATCH/DELETE /replies/{id}` | Community threads/replies (title, body markdown, tags; replies tree; owner/moderation rules basic). |

All marketplace content is user-generated; render as markdown text (no HTML injection —
frontend uses react-markdown, backend never stores rendered HTML).

## 6. Integration with other parts

- **05:** when a training job finishes, the agent/05 creates a `ModelFile` from
  `best.pt`/exported onnx (source `training`, job_id link); 07 serves it directly.
- **09:** agent gateway tools (`models_list`, `models_get`, `deployment_prepare`,
  `deployment_status`) call these services with scope checks; `deployment_prepare`
  generates a Tier-2 proposal (09 owns proposal persistence; 07 provides
  `deployment_public_dict` + validation so the proposal is precise).
- **04/10:** `/detect` preview + Deploy panels consume `run_inference`.

## 7. Acceptance criteria

1. Upload a YOLO-exported ONNX (test fixture built by `tools/atlas_make_minimal_vision_onnx.py`
   or a tiny hand-made model) → validation succeeds with correct input/output shapes.
2. `run_inference` on a synthetic 640×640 image returns parsed boxes with NMS applied
   (two overlapping boxes with same class → one kept, confidence ordering correct);
   latency_ms reported.
3. Create service → key shown once → inference via key works → key rotation invalidates
   old key → delete service removes rows + files.
4. Rate limit: 601 requests/min with one key → 429; different keys have separate buckets.
5. `GET /deploy/cloud/sts` returns a bounded upload contract that uses the caller's
   Bearer token; response contains NO AK/SK and no bucket credentials.
6. Marketplace: publish → browse → import creates a ModelFile/Dataset with
   `source=marketplace`; saves dedupe; threads + replies round-trip; HTML in body is
   stored as plain text.
7. `pytest tests/test_models.py tests/test_model_deployment_runtime.py
   tests/test_deployment_services.py tests/test_marketplace.py tests/test_detect_api.py -q` green.

## 8. Non-goals

- No GPU/Ascend/multi-instance serving; no autoscaling; no model registry versioning
  beyond ModelFile rows.
- No real SWR push/FunctionGraph deploy — helpers only, labeled.
- No commercial marketplace (payments, royalties) — MVP sharing only.
