# 同上，绕开失效/需鉴权的 docker.io 镜像代理
FROM public.ecr.aws/docker/library/node:22-alpine

WORKDIR /app

# 与本地一致：Vite envDir 为仓库根，供 loadEnv 读取（compose 中的环境变量仍优先生效）
COPY .env.development /app/.env.development
COPY frontend /app/frontend

WORKDIR /app/frontend

RUN npm ci

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
