# 使用 glibc 镜像：Vite 8 / rolldown 在 alpine(musl) 下缺少原生 binding
ARG NODE_IMAGE=node:22-bookworm-slim
FROM ${NODE_IMAGE}

WORKDIR /app

# 与本地一致：Vite envDir 为仓库根，供 loadEnv 读取
COPY .env.development /app/.env.development

# 依赖层：仅 lock + manifest + .npmrc（改源码不触发重装）
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc /app/frontend/

WORKDIR /app/frontend

# 国内 npm 源（npmmirror）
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

# 如果 Podman 不支持 --mount=type=cache，可去掉该参数
RUN --mount=type=cache,target=/root/.npm \
    npm ci --loglevel=verbose --no-audit --ignore-scripts

# 精确复制源码（不复制宿主机 node_modules/ dist/ .git/）
# 注意：即使 .containerignore 排除了 frontend/node_modules/，
# COPY frontend/ 仍然可能复制宿主机残留文件，因此这里精确复制
COPY frontend/src /app/frontend/src
COPY frontend/public /app/frontend/public
COPY frontend/index.html /app/frontend/index.html
COPY frontend/vite.config.ts /app/frontend/vite.config.ts
COPY frontend/tsconfig.json /app/frontend/tsconfig.json
COPY frontend/tsconfig*.json /app/frontend/ 2>/dev/null || true
COPY frontend/tailwind.config.* /app/frontend/ 2>/dev/null || true
COPY frontend/postcss.config.* /app/frontend/ 2>/dev/null || true
COPY frontend/scripts /app/frontend/scripts

# 静态构建
RUN node scripts/copy-fontawesome.mjs && npx vite build

EXPOSE 5173

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "5173"]

