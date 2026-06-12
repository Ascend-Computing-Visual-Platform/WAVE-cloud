# 默认 Docker Hub；国内可传 PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.12-slim-bookworm
ARG PYTHON_IMAGE=python:3.12-slim-bookworm
FROM ${PYTHON_IMAGE}

WORKDIR /app

COPY requirements.txt /app/requirements.txt
COPY backend /app/backend

WORKDIR /app/backend

# 默认走阿里云 PyPI；失败时自动回退清华 tuna。勿在镜像内 upgrade pip（易触发 /simple/pip/ SSL 错误）。
ARG PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/
ARG PIP_TRUSTED_HOST=mirrors.aliyun.com
ARG PIP_FALLBACK_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ARG PIP_FALLBACK_TRUSTED_HOST=pypi.tuna.tsinghua.edu.cn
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

CMD ["uvicorn", "app.main:asgi_app", "--host", "0.0.0.0", "--port", "5000", "--timeout-graceful-shutdown", "5"]
