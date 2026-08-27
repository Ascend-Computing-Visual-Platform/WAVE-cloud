# Prompt 04 — Projects, Datasets, Annotations, Versions

> **Role:** Build the data-management core of WAVE-cloud: project + folder hierarchy,
> image upload & storage (local files or OBS with presigned access), dataset browse,
> rectangle/polygon annotation jobs (label-studio-like JSON), bulk operations,
> dataset analytics, immutable versions (split/augment/preprocess), COCO export,
> media tokens, resource files, project preview, the model DSL editor
> (linear `nn.Sequential` → PyTorch validation), and the `/detect` preview endpoint.
> Follow `00-global-conventions.md`.
> **Needs from 01–03:** models (`Project`, `ProjectFolder`, `ProjectCollaborator`,
> `FolderPermission`, `ProjectVersion`, `Dataset`, `DatasetImage`, `AnnotationTask`,
> `ResourceFile`, `WorkspaceDataSource`, `ModelFile`), storage_local, OBS service
> (part 06 provides `services/obs.py` — implement a minimal `obs_configured()/
> presign` now if 06 isn't built yet; keep the import boundary), media-token helpers,
> `permission_resolver.require_project_permission`.
> **Exports to:** 05 (dataset materialization for training, `ProjectVersion` snapshot),
> 07 (ModelFile upload), 08 (workflow dataset import handlers), 09 (dataset audit tool).

## 1. Deliverables

```
backend/app/
  routers/projects.py            /api/v1/workspaces/{ws}/projects/*
  routers/versions.py            /api/v1/workspaces/{ws}/projects/{ps}/versions*
  routers/datasets.py            /api/v1/datasets/*
  routers/datasets_bulk.py       /api/v1/datasets/{id}/images/{tags,metadata,split,empty} + DELETE
  routers/datasets_analytics.py  /api/v1/datasets/{id}/analytics
  routers/media.py               /api/v1/media/* (token-gated file serving)
  routers/resource_files.py      /api/v1/resource-files/*
  routers/editor.py              /api/v1/model/dsl/translate + /api/v1/model/workflow/validate
  routers/detect.py              POST /api/v1/detect (preview inference, part 07 wiring)
  services/projects.py           project/folder CRUD + trash + preview
  services/dataset_browse.py     paged browsing with filters + annotation overlays
  services/dataset_bulk.py       bulk tag/metadata/split/empty/delete
  services/dataset_audit.py      provable annotation statistics (used by agent tool)
  services/dataset_structure.py  split rebalance, class listing, format checks
  services/annotation_detection.py  rectangle box extraction/normalization
  services/versions.py           version create (snapshot+splits), export, compare
  services/augmentation.py + augmentation_registry.py   augmentation catalog + apply
  services/preprocessing.py + preprocessing_registry.py preprocessing catalog + apply
  services/resource_files.py     resource file CRUD
  services/user_storage.py       (02) quota checks on upload
  tests/test_projects_folders.py, test_datasets.py, test_dataset_browse.py,
       test_dataset_bulk.py, test_dataset_annotations_query.py, test_datasets_analytics.py,
       test_annotation_detection.py, test_versions_api.py, test_editor.py,
       test_media.py, test_resource_files(→ in test_storage_*), test_augmentation*.py,
       test_preprocessing.py, test_dataset_audit(→ test_agent files in 09), test_detect_api.py
```

## 2. Projects & folders (`routers/projects.py`, `services/projects.py`)

| Endpoint (under `/workspaces/{ws}/projects`) | Behavior |
|---|---|
| `POST ""` | Create project: name, optional folder_id, project type (`detection`/`classification`/`segmentation`/`tracking`), description. Slug auto-generated (`slugify` + unique suffix). Owner becomes collaborator with `admin`. |
| `GET ""` | List (folder-filterable `?folder_id=`, search `?q=`, archived filter). |
| `GET /{project_slug}` | Detail incl. dataset summary, version count, cover image. |
| `PATCH /{project_slug}` | Update name/description/type/cover. |
| `DELETE /{project_slug}` | Soft delete (`deleted_at`) → appears in trash (part 03); trash purge hard-deletes (files on disk too). |
| `POST /{project_slug}/restore` | Restore from trash. |
| `GET /{project_slug}/preview` | Project preview payload (image grid + counts) for cards/agent overview. |
| `POST /{project_slug}/collaborators` · `PATCH/DELETE /{project_slug}/collaborators/{user_id}` | Collaborator management (part 03 permission model). |
| `GET/POST /{project_slug}/folders` · `PATCH/DELETE /folders/{folder_id}` | Folder hierarchy (parent_id, slug unique per parent, deleted_at soft delete). |
| `GET /{project_slug}/activity` | Project-scoped activity. |

## 3. Datasets (`routers/datasets.py`)

| Endpoint | Behavior |
|---|---|
| `GET /datasets?project_id=` | List datasets. |
| `POST /datasets` | Create: name, description, project_id, annotation_format (`rectangle`/`polygon`/`semseg`/`keypoint`). Status starts `draft`. |
| `GET /datasets/{id}` | Detail incl. per-split image counts, annotation status counts. |
| `DELETE /datasets/{id}` | Delete + files on disk + annotation tasks. |
| `GET /datasets/{id}/browse` | Paged browse: filters (split, empty, label, tag, search), returns image metadata + thumbnail URLs (media tokens) + annotation overlays. |
| `GET /datasets/{id}/images` | Page of images (id, filename, storage_key, split, is_empty, dims). |
| `POST /datasets/{id}/images` | **Multipart single-image upload** (the ONLY upload path): validates content-type (image/*), size ≤ `max_upload_size_bytes`, dedupe by sha256 (skip identical), assigns `split=unassigned`, updates dataset status→`uploading`→`completed` when stable; returns image row + media token. |
| `GET /datasets/{id}/images/{image_id}/presign` | OBS presigned GET when OBS configured; else 501 with `{"ok": false, "error": "obs_not_configured"}`. |
| `GET /datasets/{id}/tasks` | Annotation task list per image. |
| `PATCH /datasets/{id}/tasks/{task_id}` | Update task status/labeler. |
| `POST /datasets/{id}/annotations` | **Save annotations** (label-studio-like): `{image_id, width, height, boxes: [{label, x1,y1,x2,y2 | x,y,w,h}], polygons: [...]}`. Normalize boxes to corner format (see §5). Sets task status `completed`; auto-completes dataset `status="completed"` when all images have annotations (agent depends on this). |
| `POST /datasets/{id}/images/annotations/query` | Bulk annotation query (for board rendering). |
| `POST /datasets/{id}/annotation-status` | Status summary (labeled / in-progress / empty counts). |
| `GET /datasets/{id}/export` | **COCO export**: `?format=coco&split=train` etc.; builds COCO JSON (images, annotations with `bbox [x,y,w,h]`, categories from labels) + optional zip with images; immutable snapshot semantics (based on the version snapshot when `version_id` given). |

Bulk endpoints (`datasets_bulk.py`): `POST /images/tags` (assign tags), `POST /images/metadata`,
`POST /images/split` (move N images to split), `POST /images/empty` (mark empty),
`DELETE /images` (bulk delete by ids/filter).

Analytics (`datasets_analytics.py`): `GET /datasets/{id}/analytics` →
`{total_images, labeled, unlabeled, empty, per_split, per_label counts, class_balance,
avg_boxes_per_image, dimension_distribution}` — computed from DB rows + annotation JSON
(no ML inference).

## 4. Annotation format contract (critical — training + agent depend on it)

```json
{
  "image_id": "123",
  "width": 640, "height": 640,
  "boxes": [{"label": "Drone_Signal", "x1": 300, "y1": 220, "x2": 340, "y2": 260}],
  "polygons": []
}
```
- **Both** `x1/y1/x2/y2` (corners) and `x/y/w/h` (top-left + size) must be accepted and
  normalized to corners on write (`annotation_detection._rectangle_boxes`).
- Conversion from YOLO normalized `(class, xc, yc, w, h)` (for importer tools):
  `x1=(xc-w/2)*img_w`, `y1=(yc-h/2)*img_h`, `x2=(xc+w/2)*img_w`, `y2=(yc+h/2)*img_h`.
- Save endpoint auto-sets task `status="completed"`; `prepare_autodl_yolo_dataset`
  (part 06) requires dataset `status == "completed"` and valid `annotation_json`.

## 5. Versions (`routers/versions.py`, `services/versions.py`)

| Endpoint (under `/workspaces/{ws}/projects/{ps}`) | Behavior |
|---|---|
| `GET /versions` · `POST /versions` | Create version: `{name, description, split: {train: 0.7, val: 0.15, test: 0.15}, augmentations: [...], preprocessing: [...]}`. Validation: ratios sum to 1 (within epsilon), at least train>0; snapshot = current dataset image/annotation state (immutable copy of metadata + file references, NOT file copies — files are immutable by storage_key). |
| `GET /versions/{version_id}` · `PATCH` · `DELETE` | Detail (incl. split counts + preview params), rename/description, delete (snapshot only). |
| `GET /versions/{version_id}/images` | Images in the version snapshot, paged, with `split` overlay. |
| `GET /versions/{version_id}/export` | COCO/`dataset-structure` export from the snapshot (used by training materialization). |

- `dataset_structure.py`: `RebalanceDialog` support — recompute split assignment so
  per-class distribution matches requested ratios (stratified by label when labels
  exist, else random with seed).
- `augmentation_registry.py` / `preprocessing_registry.py`: catalogs (e.g. flip,
  rotate, brightness, blur, mosaic for augmentation; resize, normalize, grayscale,
  letterbox for preprocessing) with JSON params schema + `apply(...)` operating on
  image arrays (PIL/numpy). Applied at materialization time (part 05/06), NOT stored
  as new files — the version stores the recipe (`augmentations`, `preprocessing` JSON).
- `versions.py` also emits `emit_project_version_changed(...)` (part 01) after create.

## 6. Media, resource files, storage

- `routers/media.py`: `GET /media/{kind}/{id}` with `?tk=` media token (HMAC over
  `kind:id:user_id:expiry`, secret = `jwt_secret`). Resolves storage_key → local file
  or OBS presign → streams bytes with correct content-type; 403 `invalid_media_token`.
- `routers/resource_files.py`: `GET/POST /resource-files` (upload via multipart,
  quota-checked), `GET/DELETE /resource-files/{id}` — generic per-owner files
  (project/workspace scope), `storage_backend="local"` default, `ResourceFile` rows.
- `storage_local.py` (from 01): dataset images at `backend/data/files/datasets/{dataset_id}/{uuid}.{ext}`;
  delete removes file when no other row references the storage_key.
- **Bulk import path (documented, used by demos):** API only supports single-image
  upload. For 5,000+ images, a script writes `dataset_images` rows directly
  (`id, dataset_id, filename, storage_key, content_type, split, is_empty, created_at`),
  `resource_files` (`storage_backend="local"`), `annotation_tasks` (status
  `completed`, `updated_at` only — no `created_at` column), and copies files under
  `backend/data/files/datasets/{dataset_id}/`. Provide `scripts/` helper in this part.

## 7. Model DSL editor (`routers/editor.py`) — `POST /model/dsl/translate` & `POST /model/workflow/validate`

- DSL: a JSON/YAML description of a **linear** `nn.Sequential` model (conv/bn/act/pool/
  fc layers with params). `translate` returns Python source that builds the module;
  `validate` returns `{ok, errors: [...]}`.
- **Constraint:** only linear chains are compilable; any branch/merge/trainable
  structure must be rejected with a clear error — never "compile" arbitrary DAGs.
- Frontend `pages/Workflows/blocks/legacy/model` uses this (part 10).

## 8. `/detect` preview

`POST /api/v1/detect`: multipart image + model name → runs the ONNX preview inference
via part 07's `model_deployment` (guard import; 503 `detection_unavailable` when part 07
absent). Returns `{ok, boxes: [{label, confidence, x1,y1,x2,y2}]}`. Used by the
annotation board's AI assist.

## 9. Dataset audit (for the agent tool — implement the service, wire in 09)

`dataset_audit.compute_dataset_audit(db, dataset_id)`: counts only what is *provable*
from DB rows + stored annotation JSON: total/labeled/empty counts, per-label counts,
split distribution, invalid box detection (out-of-bounds, zero-area, label not in
class list), plus `not_measured: [...]` for anything not provable (e.g. "pixel quality").
Never invents metrics.

## 10. Acceptance criteria

1. Upload 10 images → browse returns them paged; duplicate sha256 upload is skipped;
   oversize upload → 413.
2. Save annotations in BOTH box formats → stored normalized to corners; task completed;
   dataset auto-completes when fully labeled.
3. COCO export matches images + annotations (bbox `[x,y,w,h]`), splits respected.
4. Version create with 70/15/15 → snapshot immutable: later annotation edits do NOT
   change version export; delete project → version rows gone.
5. Augmentation/preprocessing recipe applies at materialization (unit-test `apply` on
   a synthetic image: flip changes pixel layout, resize changes dims, etc.).
6. Media token: valid token streams file; missing/expired token → 403.
7. DSL: valid linear chain translates to importable source; a model with a skip
   connection → validation error, NOT a compiled lie.
8. Trash cycle: delete project → in trash; purge → files removed from disk.
9. `pytest tests/test_projects_folders.py tests/test_datasets.py tests/test_dataset_browse.py
   tests/test_dataset_bulk.py tests/test_dataset_annotations_query.py tests/test_datasets_analytics.py
   tests/test_annotation_detection.py tests/test_versions_api.py tests/test_editor.py
   tests/test_media.py tests/test_augmentation.py tests/test_augmentation_registry.py
   tests/test_preprocessing.py tests/test_detect_api.py -q` green.

## 11. Non-goals

- No video annotation, no keypoint UI (schema supports polygon/semseg/keypoint labels
  but the MVP board is rectangle-focused — keep handlers honest).
- No server-side image transformation pipeline beyond augment/preprocess recipes.
- No object-detection model training here (that's 05/06).
