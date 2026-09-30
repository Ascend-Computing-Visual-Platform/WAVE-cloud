# 默认 Docker Hub；国内可传 PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.12-slim-bookworm
ARG PYTHON_IMAGE=python:3.12-slim-bookworm
FROM ${PYTHON_IMAGE}

WORKDIR /app

# 只复制依赖清单
COPY requirements.txt /app/requirements.txt
# 注：默认安装不含 ultralytics（AGPL-3.0，见根目录 requirements-yolo.txt）。
# 若要在本镜像内启用本地 YOLO 训练（WAVE_TRAINING_AGENT_ENABLED=true）或真实检测
# （WAVE_DETECT_MODEL_PATH 指向模型），需在构建时额外安装：
#     RUN uv pip install --system -r /app/requirements-yolo.txt
# 二者默认均为关闭，因此默认镜像与本仓库的 Apache-2.0 许可一致。

WORKDIR /app/backend

# 默认走阿里云 PyPI；失败时自动回退清华 tuna
ARG PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/
ARG PIP_TRUSTED_HOST=mirrors.aliyun.com
ARG PIP_FALLBACK_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ARG PIP_FALLBACK_TRUSTED_HOST=pypi.tuna.tsinghua.edu.cn
ENV PIP_DEFAULT_TIMEOUT=300 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# 依赖层只由 requirements.txt 和基础镜像决定，业务代码变化不再触发全量安装。
# BuildKit 缓存 pip 下载；即使基础镜像更新，也能复用已下载的 wheel。
RUN --mount=type=cache,target=/root/.cache/pip \
    unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY no_proxy NO_PROXY && \
    pip install --prefer-binary \
        --retries 15 \
        --default-timeout=300 \
        --trusted-host "${PIP_TRUSTED_HOST}" \
        --trusted-host "${PIP_FALLBACK_TRUSTED_HOST}" \
        --trusted-host pypi.org \
        --trusted-host files.pythonhosted.org \
        -i "${PIP_INDEX_URL}" \
        -r /app/requirements.txt \
    || pip install --prefer-binary \
        --retries 15 \
        --default-timeout=300 \
        --trusted-host "${PIP_FALLBACK_TRUSTED_HOST}" \
        --trusted-host pypi.org \
        --trusted-host files.pythonhosted.org \
        -i "${PIP_FALLBACK_INDEX_URL}" \
        -r /app/requirements.txt

# 依赖安装完成后再精确复制代码，避免复制 data/ .venv/ 等宿主机目录。
COPY backend/app /app/backend/app
COPY backend/alembic /app/backend/alembic
COPY backend/alembic.ini /app/backend/alembic.ini
COPY tools/wave_train.py /app/tools/wave_train.py
COPY tools/modelarts_yolo_train.py /app/tools/modelarts_yolo_train.py
COPY tools/aliyun_yolo_train.py /app/tools/aliyun_yolo_train.py

EXPOSE 5000

CMD ["uvicorn", "app.main:asgi_app", "--host", "0.0.0.0", "--port", "5000", "--timeout-graceful-shutdown", "5"]
