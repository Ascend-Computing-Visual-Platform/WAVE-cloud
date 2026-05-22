# 使用 glibc 镜像：Vite 8 / rolldown 在 alpine(musl) 下缺少原生 binding
FROM docker.m.daocloud.io/library/node:22-bookworm-slim

WORKDIR /app

# 与本地一致：Vite envDir 为仓库根，供 loadEnv 读取（compose 中的环境变量仍优先生效）
COPY .env.development /app/.env.development
COPY frontend /app/frontend

WORKDIR /app/frontend

# 默认 npmmirror；海外可改 NPM_REGISTRY=https://registry.npmjs.org/，见 docker-compose.yml
ARG NPM_REGISTRY=https://registry.npmmirror.com
RUN npm config set registry "${NPM_REGISTRY}" \
    && npm ci

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
