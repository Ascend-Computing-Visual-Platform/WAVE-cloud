# WAVE Auto-Annotator Service

GPU inference service for automatic image annotation using YOLO models (Ultralytics). Runs as a standalone microservice and connects to the main WAVE platform via HTTP.

## Quick Start

```bash
cp .env.example .env
# Edit .env — set WAVE_ANNOT_AUTH_TOKEN to a shared secret

# Docker (requires nvidia-docker runtime)
docker compose up --build

# Or run directly on the host (Python 3.11 recommended)
python3.11 -m venv .venv
. .venv/bin/activate

# CUDA 12.8 wheels are required for Blackwell (sm_120) GPUs such as the RTX 50xx
# series; the default PyPI torch build only ships kernels up to sm_90.
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
pip install -r requirements.txt

# Point the model cache at a writable local dir and start the server.
# Keep it to a SINGLE worker — see "Concurrency & Deployment" below.
WAVE_ANNOT_MODEL_CACHE_DIR="$PWD/.models/cache" \
  uvicorn app.main:app --host 0.0.0.0 --port 8090 --workers 1
```

Verify it's up:

```bash
curl http://localhost:8090/health
```

Test a prediction:

```bash
curl -X POST http://localhost:8090/api/predict \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{
    "image_url": "https://ultralytics.com/images/bus.jpg",
    "model": {"source": "yolov8n"}
  }'
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `WAVE_ANNOT_AUTH_TOKEN` | *(none)* | Shared bearer token. If unset the service refuses requests (503) unless `WAVE_ANNOT_ALLOW_UNAUTHENTICATED=true`. |
| `WAVE_ANNOT_ALLOW_UNAUTHENTICATED` | `false` | Explicitly allow running with no token. Development only. |
| `WAVE_ANNOT_DEVICE` | `0` | GPU device index, or `cpu` for CPU-only mode. |
| `WAVE_ANNOT_MODEL_CACHE_DIR` | `/models/cache` | Directory to cache downloaded model weights. |
| `WAVE_ANNOT_MAX_CACHED_MODELS` | `3` | Max models kept in VRAM (LRU eviction). |
| `WAVE_ANNOT_MAX_IMAGE_BYTES` | `20971520` | Max image size in bytes (20 MB). |
| `WAVE_ANNOT_MAX_MODEL_BYTES` | `1073741824` | Max downloaded model weight size (1 GiB). |
| `WAVE_ANNOT_MAX_CONCURRENT_FETCHES` | `8` | Max concurrent image downloads per batch. |
| `WAVE_ANNOT_ALLOWED_HOSTS` | *(empty)* | Comma-separated host allowlist for image/model fetches. Empty allows any host except cloud metadata endpoints. |
| `WAVE_ANNOT_DEFAULT_IMGSZ` | `640` | Default inference image size. |
| `WAVE_ANNOT_DEFAULT_CONFIDENCE` | `0.25` | Default confidence threshold. |
| `WAVE_ANNOT_DEFAULT_IOU` | `0.45` | Default IoU threshold for NMS. |
| `WAVE_ANNOT_HOST` | `0.0.0.0` | Server bind address. |
| `WAVE_ANNOT_PORT` | `8090` | Server port. |

## API Endpoints

### `GET /health`

Returns service status, version, and GPU info.

### `GET /ready`

Returns whether models are loaded and GPU memory usage.

### `POST /api/predict`

Single image inference.

```json
{
  "image_url": "https://example.com/image.jpg",
  "model": {"source": "yolov8n"},
  "confidence_threshold": 0.25,
  "iou_threshold": 0.45,
  "imgsz": 640
}
```

Model source can be:
- `{"source": "yolov8n"}` — Ultralytics hub model name
- `{"source": "/path/to/weights.pt"}` — local path on the GPU server
- `{"download_url": "https://..."}` — download URL for model weights

### `POST /api/predict/batch`

Batch inference (up to 200 images). Images are fetched concurrently, inference runs sequentially on the GPU.

```json
{
  "images": [
    {"image_url": "https://example.com/img1.jpg", "image_id": "1"},
    {"image_url": "https://example.com/img2.jpg", "image_id": "2"}
  ],
  "model": {"source": "yolov8n"},
  "confidence_threshold": 0.25
}
```

## Using Custom Model Weights

Place your `.pt` weights file anywhere accessible to the GPU server, then reference it:

```json
{"source": "/models/SDD-YOLOnv1.0.pt"}
```

Or host it at a URL and use:

```json
{"download_url": "https://example.com/SDD-YOLOnv1.0.pt"}
```

The service caches downloaded models locally in `WAVE_ANNOT_MODEL_CACHE_DIR`.

## Concurrency & Model Loading

The registry (`app/inference/registry.py`) is written so that concurrent requests cannot multiply GPU memory or corrupt the weight cache:

- **One load per model.** A load is guarded by a per-key lock, so N simultaneous first-requests for the same model (hub name or `download_url`) build exactly **one** backend instead of N private copies in VRAM. A warm-cache read takes a lock-free fast path, so an already-loaded model never queues behind an in-flight load of a different model. Distinct models still load in parallel.
- **Safe downloads.** Weights are written to a unique temp path (`<name>.<pid>.<thread>.part`) and then renamed into the cache atomically, so an interrupted or concurrent download can never leave a truncated `.pt` that a later request would load.
- **Bounded VRAM.** Loaded models are kept in an LRU cache capped by `WAVE_ANNOT_MAX_CACHED_MODELS` (default 3).

## Deployment (GPU server)

- **Run a single Uvicorn worker.** The model cache and per-key load locks are per-process. `--workers N` gives each worker its own cache and loads its own copy of every model, multiplying VRAM use by N. Scale out by running separate processes on separate GPUs (each pointed at a different `WAVE_ANNOT_DEVICE`), not by adding workers to one process.
- **Pin `WAVE_ANNOT_ALLOWED_HOSTS` in production** rather than leaving it empty. Entries match literally: `*.ultralytics.com` matches subdomains but **not** the bare `ultralytics.com` — list both if you need both.
- The service refuses all requests (503) unless `WAVE_ANNOT_AUTH_TOKEN` is set, or `WAVE_ANNOT_ALLOW_UNAUTHENTICATED=true` is set explicitly for local development only. An unauthenticated GPU host is an open inference and storage proxy.

## Connecting to the Main Platform

In the main WAVE backend `.env`:

```
WAVE_ANNOTATOR_URL=http://<gpu-server-ip>:8090
WAVE_ANNOTATOR_TOKEN=<same secret as WAVE_ANNOT_AUTH_TOKEN>
WAVE_ANNOTATOR_TIMEOUT=300.0
WAVE_ANNOTATOR_DEFAULT_MODEL=yolov8n
# Address the GPU service uses to fetch images back from this platform's
# /api/media/* routes. Leave blank to fall back to VELA_PUBLIC_BASE_URL.
WAVE_ANNOTATOR_MEDIA_BASE=
```

If `WAVE_ANNOTATOR_URL` is not set, the workflow engine falls back to a stub with mock data. If it *is* set but the service errors, the workflow step fails rather than fabricating annotations.

## Running Without a GPU

Set `WAVE_ANNOT_DEVICE=cpu` in `.env`. Inference will be slower but functional for testing.

## Podman

Works the same as Docker:

```bash
podman-compose up --build
```
