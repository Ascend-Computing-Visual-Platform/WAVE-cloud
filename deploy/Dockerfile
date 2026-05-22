# 生产级 Dockerfile — 多阶段构建
# 构建: docker build -f deploy/Dockerfile -t acvp-cloud:latest .
# 运行: docker run -p 5000:5000 --env-file .env acvp-cloud:latest

# ── 阶段1: 构建前端 ──
ARG NODE_IMAGE=node:22-alpine
FROM ${NODE_IMAGE} AS frontend-builder

WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./frontend/

ARG NPM_REGISTRY=https://registry.npmmirror.com
RUN cd frontend && npm config set registry "${NPM_REGISTRY}" && npm ci --verbose

COPY frontend/ ./frontend/
COPY .env.development ./
RUN cd frontend && npm run build

# ── 阶段2: Python 运行时 ──
ARG PYTHON_IMAGE=python:3.12-slim-bookworm
FROM ${PYTHON_IMAGE}

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# 复制后端代码和依赖
COPY requirements.txt /app/requirements.txt
COPY backend /app/backend

# 复制前端构建产物到后端静态目录
COPY --from=frontend-builder /src/frontend/dist /app/backend/static/dist

WORKDIR /app/backend

# 安装 Python 依赖（不 upgrade pip，避免镜像 SSL EOF；失败回退阿里云）
ARG PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ARG PIP_TRUSTED_HOST=pypi.tuna.tsinghua.edu.cn
ARG PIP_FALLBACK_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/
ARG PIP_FALLBACK_TRUSTED_HOST=mirrors.aliyun.com
ENV PIP_DEFAULT_TIMEOUT=300 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
RUN pip install --no-cache-dir \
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
CMD ["gunicorn", "app.main:asgi_app", "--bind", "0.0.0.0:5000", "--workers", "2", "--worker-class", "uvicorn.workers.UvicornWorker", "--timeout", "120"]
