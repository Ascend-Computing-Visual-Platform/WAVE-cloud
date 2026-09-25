# 生产级 Dockerfile — 多阶段构建
# 构建: docker build -f deploy/Dockerfile -t acvp-cloud:latest .
# 运行: docker run -p 5000:5000 --env-file .env acvp-cloud:latest

ARG NODE_IMAGE=node:22-alpine
ARG PYTHON_IMAGE=python:3.12-slim-bookworm

# ── 阶段1: 构建前端 ──
FROM ${NODE_IMAGE} AS frontend-builder

WORKDIR /src
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./frontend/

ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV NPM_CONFIG_REGISTRY=${NPM_REGISTRY} \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_DISTURL=https://npmmirror.com/mirrors/node/ \
    NPM_CONFIG_ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
    NPM_CONFIG_ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
    NPM_CONFIG_SASS_BINARY_SITE=https://npmmirror.com/mirrors/node-sass/ \
    NPM_CONFIG_PHANTOMJS_CDNURL=https://npmmirror.com/mirrors/phantomjs/ \
    NPM_CONFIG_CHROMEDRIVER_CDNURL=https://npmmirror.com/mirrors/chromedriver/ \
    NPM_CONFIG_OPERADRIVER_CDNURL=https://npmmirror.com/mirrors/operadriver/ \
    NPM_CONFIG_SELENIUM_CDNURL=https://npmmirror.com/mirrors/selenium/ \
    NPM_CONFIG_NODE_INSPECTOR_CDNURL=https://npmmirror.com/mirrors/node-inspector/ \
    NPM_CONFIG_PYTHON_MIRROR=https://npmmirror.com/mirrors/python/
RUN --mount=type=cache,target=/root/.npm \
    cd frontend && npm ci --loglevel=verbose --no-audit --ignore-scripts

COPY frontend/ ./frontend/
# Production build uses code defaults for VITE_* env vars (no .env file needed)
# Rely on resolveApiBase() default "/api", VITE_USE_MOCK default false, etc.
RUN cd frontend && node scripts/copy-fontawesome.mjs && npm run build

# ── 阶段2: Python 运行时 ──
FROM ${PYTHON_IMAGE}

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# 复制后端依赖与源码（仅运行时必需，排除 tests/ 等非必要文件）
COPY requirements.txt /app/requirements.txt
COPY backend/app /app/backend/app
COPY backend/alembic /app/backend/alembic
COPY backend/alembic.ini /app/backend/alembic.ini
COPY tools/wave_train.py /app/tools/wave_train.py
COPY tools/modelarts_yolo_train.py /app/tools/modelarts_yolo_train.py
COPY tools/aliyun_yolo_train.py /app/tools/aliyun_yolo_train.py

# 复制前端构建产物到后端静态目录
COPY --from=frontend-builder /src/frontend/dist /app/backend/static/dist

WORKDIR /app/backend

# 安装 Python 依赖（不 upgrade pip，避免镜像 SSL EOF；失败回退清华 tuna）
ARG PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ARG PIP_TRUSTED_HOST=pypi.tuna.tsinghua.edu.cn
ARG PIP_FALLBACK_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/
ARG PIP_FALLBACK_TRUSTED_HOST=mirrors.aliyun.com
ENV PIP_DEFAULT_TIMEOUT=300 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# 运行时主机没有 NVIDIA GPU：训练在 ModelArts/云 GPU 上跑，GPU 推理在独立的
# auto-annotator 服务里。若不做这一步，ultralytics 会从 PyPI 拉 CUDA 版 torch
# 和 2GB+ 的 nvidia-* 轮子，镜像会膨胀数倍，超出部署主机的磁盘。
# 先装 CPU 版 torch/torchvision，requirements.txt 里 ultralytics 的
# `torch>=1.8` / `torchvision>=0.9` 由已安装版本满足，不会再拉 CUDA 版。
RUN unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY no_proxy NO_PROXY && \
    pip install --no-cache-dir \
        --retries 15 \
        --default-timeout=300 \
        --index-url https://download.pytorch.org/whl/cpu \
        torch torchvision

RUN unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY no_proxy NO_PROXY && \
    pip install --no-cache-dir \
        --retries 15 \
        --default-timeout=300 \
        --trusted-host "${PIP_TRUSTED_HOST}" \
        --trusted-host "${PIP_FALLBACK_TRUSTED_HOST}" \
        --trusted-host pypi.org \
        --trusted-host files.pythonhosted.org \
        -i "${PIP_INDEX_URL}" \
        -r /app/requirements.txt \
    || pip install --no-cache-dir \
        --retries 15 \
        --default-timeout=300 \
        --trusted-host "${PIP_FALLBACK_TRUSTED_HOST}" \
        --trusted-host pypi.org \
        --trusted-host files.pythonhosted.org \
        -i "${PIP_FALLBACK_INDEX_URL}" \
        -r /app/requirements.txt

EXPOSE 5000

# 生产环境使用 Gunicorn + UvicornWorker
# Workers: 4 handles concurrent requests; for CPU-bound scaling adjust based on cores.
# NOTE: multi-worker deployments require Redis-backed rate limiting (see middleware.py).
# --preload ensures table creation (lifespan) runs once in the master before workers fork.
CMD ["gunicorn", "app.main:asgi_app", "--bind", "0.0.0.0:5000", "--workers", "4", "--worker-class", "uvicorn.workers.UvicornWorker", "--timeout", "120"]
