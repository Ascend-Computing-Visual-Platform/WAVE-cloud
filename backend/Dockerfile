# 默认 Docker Hub；国内可传 PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.12-slim-bookworm
ARG PYTHON_IMAGE=python:3.12-slim-bookworm
FROM ${PYTHON_IMAGE}

WORKDIR /app

# 只复制依赖清单
COPY requirements.txt /app/requirements.txt

# 精确复制后端代码（避免 COPY backend /app/backend 把 data/ .venv/ 1.7GB 全复制进去）
COPY backend/app /app/backend/app
COPY backend/alembic /app/backend/alembic
COPY backend/alembic.ini /app/backend/alembic.ini
COPY tools/wave_train.py /app/tools/wave_train.py
COPY tools/modelarts_yolo_train.py /app/tools/modelarts_yolo_train.py
COPY tools/aliyun_yolo_train.py /app/tools/aliyun_yolo_train.py
# 如果有其他必要目录，在这里单独添加，例如：
# COPY backend/scripts /app/backend/scripts

WORKDIR /app/backend

# 默认走阿里云 PyPI；失败时自动回退清华 tuna
ARG PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/
ARG PIP_TRUSTED_HOST=mirrors.aliyun.com
ARG PIP_FALLBACK_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ARG PIP_FALLBACK_TRUSTED_HOST=pypi.tuna.tsinghua.edu.cn
ENV PIP_DEFAULT_TIMEOUT=300 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# --prefer-binary：优先下载预编译 wheel，避免从源码编译（内存杀手）
RUN unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY no_proxy NO_PROXY && \
    pip install --no-cache-dir --prefer-binary \
        --retries 15 \
        --default-timeout=300 \
        --trusted-host "${PIP_TRUSTED_HOST}" \
        --trusted-host "${PIP_FALLBACK_TRUSTED_HOST}" \
        --trusted-host pypi.org \
        --trusted-host files.pythonhosted.org \
        -i "${PIP_INDEX_URL}" \
        -r /app/requirements.txt \
    || pip install --no-cache-dir --prefer-binary \
        --retries 15 \
        --default-timeout=300 \
        --trusted-host "${PIP_FALLBACK_TRUSTED_HOST}" \
        --trusted-host pypi.org \
        --trusted-host files.pythonhosted.org \
        -i "${PIP_FALLBACK_INDEX_URL}" \
        -r /app/requirements.txt

EXPOSE 5000

CMD ["uvicorn", "app.main:asgi_app", "--host", "0.0.0.0", "--port", "5000", "--timeout-graceful-shutdown", "5"]
