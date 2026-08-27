# Prompt 05 — Training Control Plane

> **Role:** Build the training control plane: the **TaskSpec** schema + model catalog
> (single source of parameter truth), task templates, pipeline preview/dry-run,
> **TrainingJob** lifecycle (create/claim/status/metrics/logs/finish/stop), the local
> **Training Agent** worker (claims jobs, materializes datasets, spawns runners,
> writes results — via direct DB, not HTTP loopback), artifact manifests + integrity
> verification, the cloud job-sync worker, and the local training runners
> (`tools/wave_train.py`, `tools/wave_classify.py`, `tools/wave_track.py`).
> Follow `00-global-conventions.md`.
> **Needs from 01–04:** models (`TrainingJob`, `ProjectVersion`, `Dataset`,
> `DatasetImage`, `AnnotationTask`, `ModelFile`, `ComputeSession`), `jobs`-related
> settings, `dataset_structure`/`versions` (snapshot export), realtime emit helpers,
> `permission_resolver` deps. **Exports to:** 06 (providers consume the same TaskSpec
> semantics; compute sessions), 07 (checkpoint artifacts), 09 (agent tools
> `training_prepare/status/logs`), 10 (TrainStudio API).

## 1. Deliverables

```
backend/app/
  schemas/task_spec.py            TaskSpec + sub-schemas + MODEL_CATALOG (exact spec below)
  routers/jobs.py                 /api/v1/jobs/* (full lifecycle)
  routers/train.py                /api/v1/train/repos (CodeArts repo binding)
  routers/task_specs.py           /api/v1/task-templates*, /task-specs/validate*
  routers/pipelines.py            /api/v1/pipelines/{preview,dry-run,jobs}
  routers/compute.py              /api/v1/compute/* (quote, sessions — session lifecycle
                                  belongs to 06; implement the router shell + quote here)
  services/jobs.py                job_to_dict, load_json_object, create/update helpers
  services/task_templates/        registry.py + templates per task type
  services/training_artifacts.py  artifact manifest (sha256) + listing
  services/artifact_integrity.py  verify artifacts (size/time bounded)
  services/imagefolder_dataset.py ImageFolder materialization for classification
  services/local_only.py          local-edition policy helpers
  tasks/training_agent_worker.py  TrainingAgent (start/stop + worker loop)
  tasks/job_sync_worker.py        JobSyncWorker (provider status sync)
  scripts/run_training_agent.py   standalone agent entrypoint (--api-base, --runner-id, --poll-seconds)
  tools/wave_train.py             local YOLO runner (exact CLI contract below)
  tools/wave_classify.py          classification runner (resnet50/alexnet, ImageFolder)
  tools/wave_track.py             tracking runner (honest minimal/unsupported states)
  tests/test_jobs_api.py, test_jobs.py, test_training_agent_worker.py,
       test_task_specs_api.py, test_training_artifacts.py, test_imagefolder_dataset.py,
       test_wave_classify_runner.py, test_train.py, test_autodl/... (06), test_pipelines(→test_pipelines.py)
```

## 2. `schemas/task_spec.py` — EXACT contract (reproduce faithfully)

```python
TaskType = Literal["classify", "detect", "track", "segment"]
DatasetFormat = Literal["imagefolder", "mask-pairs", "yolo", "coco", "coco-seg", "mot"]
ModelFamily = Literal["alexnet","resnet","mobilenet","efficientnet","yolo","rtdetr",
                      "segformer","deeplab","siamfcpp","bytetrack","botsort","unet"]
ComputeProviderName = Literal["local_docker","local_gpu_agent","ssh_gpu","huawei_modelarts"]
ExportFormat = Literal["torchscript","onnx","tensorrt","ascend_om"]
BatchSize = int | Literal["auto"]
PruneMethod = Literal["structured","unstructured","bn_channel","magnitude"]
QuantizeMethod = Literal["fp16","int8_ptq","int8_qat"]
QuantizeBackend = Literal["torch","onnxruntime","tensorrt","ascend"]
```

- **MODEL_CATALOG** entries (label, family, tasks): `alexnet`(classify), `resnet50`(classify),
  `yolov5`(detect), `yolov8`(detect,segment), `yolov11`(detect,segment), `yolo11`(detect,segment),
  `yolo26`(detect), `siamfcpp`(track), `bytetrack`(track), `unet`(segment), `unetpp`(segment).
- **TASK_DEFAULTS**: classify→(imagefolder, resnet50); detect→(yolo, yolo26);
  track→(mot, bytetrack); segment→(coco-seg, unetpp).
- **TASK_DATASET_FORMATS**: classify={imagefolder}; detect={yolo,coco}; track={mot,yolo};
  segment={mask-pairs,coco-seg,coco,yolo}.
- `DatasetSpec{id, version_id, format, local_path}` (strip validators; `local_path`
  required for classify — see pitfalls).
- `ModelSpec{family, name, pretrained=True, checkpoint}` — `_normalize_model_name`
  with alias map (`yolo26n→yolo26`, `yolov26→yolo26`, `yolov26n→yolo26`,
  `yolo11n→yolo11`, `yolov11n→yolov11`, `siamfc++→siamfcpp`, `unet++→unetpp`,
  `u-net→unet`, `u-net++→unetpp`; `++→pp`, lowercase, strip). Unknown → ValueError.
  `_strip_checkpoint` regex:
  `r"(?:yolov5[nslmx]u?|yolov8[nslmx]|yolo11[nslmx]|yolo26[nslm])(?:-seg)?\.pt"` OR
  `r"resnet50|resnet18|alexnet|mobilenet"` (keep `\.pt` raw-string correct).
- `TrainConfig{epochs=50(1..1000), batch="auto", imgsz=640(32..4096), optimizer="adamw",
  lr=0.001, workers=4(0..128), seed=42}`.
- `DistillConfig{enabled=False, teacher_model, alpha, temperature}`;
  `PruneConfig{enabled=False, method="magnitude", ratio=0.2, finetune_epochs=5}`;
  `QuantizeConfig{enabled=False, method="fp16", backend="torch"}`;
  `CompressionConfig{distill, prune, quantize}`.
- `ComputeConfig{provider="local_docker", profile_id, max_budget, max_hours, gpu_type, image_id, image_label}`.
- `ExportConfig{formats=["onnx"], benchmark=True}` (dedupe, non-empty).
- `TaskSpec{task_type="detect", dataset, model, train, compression, compute, export}` +
  `model_validator(mode="after")`: apply task defaults; validate model supports task;
  validate dataset format for task; `ascend_om` export → prepend `"onnx"`; ascend
  quantize only fp16/int8_ptq.
- **No hardcoded Windows paths anywhere** (defaults are None, not `E:\...`).

## 3. TrainingJob lifecycle

`TrainingJob` model: `id` (UUID str PK), `workspace_id`, `project_id`, `dataset_id`,
`config_json` (the TaskSpec dict — one field, no column-per-param), `status`
(`queued|running|succeeded|failed|canceled`), `provider` (from
`task_spec.compute.provider`), `runner_id`, `metrics_json`, `logs_text`, `error`,
`started_at`, `finished_at`, `created_at`, `updated_at`. Store checkpoints/artifacts
via `ModelFile`/artifact rows (07 owns serving; here write artifact manifests).

Endpoints (`routers/jobs.py`):

| Endpoint | Behavior |
|---|---|
| `GET /jobs` | List (filters: status, project_id, provider; paginated). Excluded from access-log noise. |
| `POST /jobs` | Create from `{task_spec, ...}`; validate TaskSpec (422 with details); persist `config_json`; status `queued`; **requires `compute.provider`** (claim filtering depends on it — see §4); returns job dict. |
| `POST /jobs/agent/claim` | Agent auth via `job_agent_secret` header; claims a `queued` job for `provider` (query param); atomically `queued→running` (UPDATE ... WHERE status='queued'), sets `runner_id`, `started_at`; returns job + dataset materialization instructions. 404 `"no_job_available"` when none. |
| `POST /jobs/agent/heartbeat` | Updates `updated_at` (keeps claim alive). |
| `GET /jobs/agent/status` | Agent-side status (which runner, pending jobs). |
| `GET /jobs/{id}` · `GET /jobs/{id}/result` | Job detail (parsed task_spec + metrics); result = metrics + artifact list + error. |
| `GET /jobs/{id}/checkpoints` | Checkpoint list (ModelFile rows linked to job). |
| `GET /jobs/{id}/agent/dataset` | Materialization payload for the agent (dataset rows → YOLO/ImageFolder layout instructions + annotation JSON). |
| `POST /jobs/{id}/agent/sync-output` | Agent uploads artifact inventory (paths, sizes, sha256) → stored. |
| `PATCH /jobs/{id}` | Update fields (owner). |
| `POST /jobs/{id}/control` | Control op (cancel/priority) — cancel sets `canceled` if still queued/running (running cancels are best-effort; honest). |
| `POST /jobs/{id}/metrics` | Agent pushes metrics (validation split: precision/recall/mAP50/mAP50-95/fitness for detect/segment; accuracy etc. for classify) → `metrics_json` + `emit_job_metrics`. |
| `POST /jobs/{id}/logs` | Agent appends log lines → `logs_text` + `emit_job_log`. |
| `GET /jobs/{id}/logs` | Log tail (`?offset=&limit=` bounded). |
| `POST /jobs/{id}/start` · `POST /jobs/{id}/finish` | Agent: start (status running), finish (status succeeded/failed + final metrics + error message + artifact manifest) → `emit_job_metrics`; DB update is authoritative (idempotent: finishing a finished job returns stored result). |
| `POST /jobs/{id}/migrate` | Provider migration (queued only). |
| `POST /jobs/{id}/refresh` | Force provider status sync (delegates to 06). |
| `POST /jobs/{id}/stop` | Stop/cancel — strict rate bucket. |

`routers/train.py`: `GET/POST /train/repos` — CodeArts repo binding (CodeArtsBinding
model; token encrypted; used for ModelArts training code).

`routers/task_specs.py`: `GET /task-templates` (catalog), `GET /task-templates/{task_type}`
(default TaskSpec), `POST /task-specs/validate` (returns normalized spec + errors),
`POST /task-specs/validate-yolo` (dataset layout check), `POST /task-specs/validate-dataset`.

`routers/pipelines.py`: `POST /pipelines/preview` (render training command preview from
TaskSpec — the exact CLI that a runner would receive), `POST /pipelines/dry-run`
(validate without executing), `POST /pipelines/jobs` (create job from pipeline spec).

## 4. Training Agent (`tasks/training_agent_worker.py` + `scripts/run_training_agent.py`)

**Architecture rule (learned the hard way): the agent uses DIRECT DB access, not HTTP
loopback.** `urllib` → `http://127.0.0.1:5000` from inside uvicorn threads returns
HTTP 502 consistently. The agent therefore:
- `_claim_job()`: query `TrainingJob` directly for `mode=local` (provider
  `local_gpu_agent` or any queued local job), atomically claim (`queued→running`,
  `runner_id`). Tries HTTP first for remote-agent compatibility, falls back to direct
  DB on failure.
- `_send_metrics()` / `_finish_job()`: **DB-first, HTTP best-effort** —
  `_update_job_db()` ALWAYS runs (guaranteed state), then HTTP POST for Socket.IO
  notifications only. This prevents jobs stuck at `running` forever.
- `_send_heartbeat()` / `_send_log()`: HTTP-based best-effort (realtime only).
- `_materialize_platform_dataset()`: version snapshot → YOLO layout
  (`{root}/train|valid|test/images + labels/*.txt` in normalized class index order,
  `data.yaml` with `path/names/nc`) or ImageFolder layout (classify); writes under a
  per-job working dir.
- `_spawn_training()`: builds CLI (below), spawns with **stdout redirected to a FILE**
  (`training_output.log`), env sanitized (`process_env = {k:v for k,v in os.environ.items()
  if not k.startswith("PYTHONPATH")}`, `PYTHONNOUSERSITE=1`), `start_new_session=True`,
  `proc.wait(timeout=7200)`, then `os.killpg(os.getpgid(proc.pid), signal.SIGTERM)` to
  reap DataLoader workers, then parse the log file. NEVER `stdout=PIPE` +
  `communicate()` (PyTorch `\r` progress bars + orphaned DataLoader workers deadlock it).
- Python path: pass `.venv/bin/python` **without** `.resolve()` (it's a uv-managed
  symlink; resolving breaks deps).
- Runner contract: after completion parse `{"type": "metrics", ...}` JSON lines from
  the log, read `artifact_manifest.json`, call `_finish_job()` with metrics + artifacts.
- `start_training_agent()` / `stop_training_agent()` lifecycle used by `main.py`
  lifespan; disabled when `wave_training_agent_enabled=false` (default in cloud mode —
  run standalone instead):
  `WAVE_TRAINING_AGENT_ENABLED=true PYTHONPATH="backend" python scripts/run_training_agent.py --api-base http://127.0.0.1:5000 --runner-id local-rtx5060 --poll-seconds 5`.

## 5. Local runners (`tools/`)

**`tools/wave_train.py`** — CLI (reproduce exactly):
`[wave-train] --task {detect|classify|segment} --data <yolo-root/data.yaml | imagefolder-root>
--output <artifacts dir> --model <name> --epochs N --batch {int|auto} --imgsz N --workers N
--device 0 --name run-name --fraction 1.0 [--materialize] --seed 42 --dataset-format {yolo|imagefolder}
--optimizer {sgd|adam|adamw|rmsprop} --lr 0.001 --export {onnx,torchscript,tensorrt,ascend_om,csv}
[--disable-amp] [--distill] [--teacher M] [--prune [method]] [--prune-ratio 0.2]
[--quantize [method]] [--quant-backend backend]`.
Behavior: load/repair YOLO `data.yaml` (auto `path/train/val/test`, `names=["object"]`,
`nc`); materialize subset when `--materialize` or `fraction<1` or root not writable;
set `YOLO_CONFIG_DIR/MPLCONFIGDIR/WANDB_DISABLED` under output; print
`{"runtime": {...}}` + `{"train": {...}}` JSON lines; run `YOLO(model).train(...)`
(amp on unless `--disable-amp`; `fraction` passthrough); copy `best.pt/last.pt/results.csv`;
print `{"type":"metrics","epoch":N,"precision":...,"recall":...,"mAP50":...,"mAP50-95":...,"fitness":...}`
(metrics suffix `M` for segment, `B` otherwise); export requested formats (onnx/torchscript
real via `model.export`; tensorrt/ascend_om explicitly `skipped` with reason — never fake);
compression strategies → `skipped` with reason (distill/prune/quantize NOT implemented
in local runner — honest); write `artifact_manifest.json`
`{version:1, algorithm:"sha256", artifacts:[{path,size_bytes,sha256}]}`; final summary
`{status:"succeeded"|"failed", ...}`; `--task classify` delegates to `wave_classify.py`.

**`tools/wave_classify.py`** — classification runner: `--data` = ImageFolder root
(`train/<Class>/`, `val/<Class>/`, `test/<Class>/`; class = folder name); 70/15/15
stratified split when splits missing; supports `resnet50`/`resnet18`/`alexnet`
(aliases `resnet→resnet50`), ImageNet-pretrained, imgsz 224, AdamW lr 3e-4; same
metrics JSON + artifact manifest conventions; checkpoint validator accepts
`resnet50|resnet18|alexnet|mobilenet` names (part of `_strip_checkpoint` above).
Pitfall: newer torch `torch.onnx.export` imports `onnxscript` — if export fails with
`ModuleNotFoundError: No module named 'onnxscript'` AFTER training, mark job succeeded
from `training_metrics.json` (export is the only failure).

**`tools/wave_track.py`** — tracking runner skeleton: accepts `--task track`, honest
status (`skipped`/`not_implemented` with reason) until MOT pipeline is real. Do not
fake tracking metrics.

`services/imagefolder_dataset.py`: verify ImageFolder layout, class list, stratified
split creation (`70/15/15`), `--dataset-format imagefolder` glue.

## 6. Artifacts & integrity

- `training_artifacts.py`: `write_artifact_manifest(output_dir)` (same as runner —
  shared helper), `list_artifacts(job_id)`, artifact row persistence.
- `artifact_integrity.py`: `verify_artifact(path, expected_sha256, max_bytes=512MB,
  timeout_seconds=120)` — streamed sha256, size/time bounds; used by finish + agent
  sync + cloud artifact verification (06).

## 7. Job sync worker (`tasks/job_sync_worker.py`)

- `JobSyncWorker(interval_seconds)`: background thread; `start()/stop(timeout)/run_once()`.
- `_sync_cycle()`: for each `running` job with a cloud provider (06 registry), call
  provider `status()`; on terminal state → update job (succeeded/failed + artifacts),
  emit realtime events; on transient error → `_update_sync_snapshot` (provider raw
  payload snapshot, no fake success).
- Embedded in lifespan when `wave_job_sync_embedded`; production runs it standalone
  (documented in deploy part). Guard against double-start (threading.Lock, idempotent).

## 8. Acceptance criteria

1. `TaskSpec` validator matrix green: defaults per task type; model/task mismatch
   rejected; checkpoint regex accepts `yolo11n.pt`/`yolov8n-seg.pt`/`resnet50` and
   rejects `foo.pt`; `ascend_om` forces onnx first; batch `auto` ok.
2. Create job → claim (agent secret) → metrics → logs → finish round-trip; claim is
   atomic under two concurrent claims (only one wins); finish idempotent.
3. Agent runs a real 1-epoch smoke training against a tiny generated YOLO dataset
   (test fixture) and reports `succeeded` with metrics + manifest; subprocess uses
   file-based stdout (test asserts no PIPE deadlock by completing).
4. `wave_train.py` smoke: `--task detect --model yolo11n --epochs 1 --export onnx`
   produces `best.pt` + `artifact_manifest.json` + metrics JSON line on a CPU
   machine (with `--device cpu` override where the harness allows) — CI skips CUDA
   requirement unless GPU present (`print_runtime(require_cuda=False)` for tests).
5. Sync worker: mocked provider status flips a running job to succeeded and writes
   snapshot; non-terminal transient errors don't corrupt job state.
6. `pytest tests/test_jobs_api.py tests/test_jobs.py tests/test_training_agent_worker.py
   tests/test_task_specs_api.py tests/test_training_artifacts.py tests/test_imagefolder_dataset.py
   tests/test_wave_classify_runner.py tests/test_train.py -q` green.

## 9. Non-goals

- No distributed queue (SQLite-polling agent is the honest current design; document it).
- Compression (distill/prune/quantize) stays `skipped`-labeled in local runners.
- No training on this part's plate for AutoDL/ModelArts — 06 consumes the same
  TaskSpec/job contract.
