# 使用 AWS Public ECR 上的 Docker Hub 官方副本，避免国内镜像站对 docker.io 返回 401 时无法构建
FROM public.ecr.aws/docker/library/python:3.12-slim-bookworm

WORKDIR /app

COPY requirements.txt /app/requirements.txt
COPY backend /app/backend

WORKDIR /app/backend

# 默认走清华 PyPI，降低 IncompleteRead/超时；官方源示例见 docker-compose.yml 注释
ARG PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ARG PIP_TRUSTED_HOST=pypi.tuna.tsinghua.edu.cn
ENV PIP_DEFAULT_TIMEOUT=300
RUN pip install --no-cache-dir --upgrade pip setuptools wheel \
    && pip install --no-cache-dir \
         --retries 20 \
         --default-timeout=300 \
         --trusted-host "${PIP_TRUSTED_HOST}" \
         -i "${PIP_INDEX_URL}" \
         -r /app/requirements.txt

EXPOSE 5000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "5000"]
