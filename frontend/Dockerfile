# 使用 glibc 镜像：Vite 8 / rolldown 在 alpine(musl) 下缺少原生 binding
# 默认 Docker Hub；国内镜像 TLS 异常时可改 build-arg，见 docker-compose.yml
ARG NODE_IMAGE=node:22-bookworm-slim
FROM ${NODE_IMAGE}

WORKDIR /app

# 与本地一致：Vite envDir 为仓库根，供 loadEnv 读取（compose 中的环境变量仍优先生效）
COPY .env.development /app/.env.development

# 依赖层：仅 lock + manifest + .npmrc（legacy-peer-deps），改源码不触发重装
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc /app/frontend/

WORKDIR /app/frontend

# 国内 npm 源（npmmirror）：registry + 常见二进制/headers 镜像，见 https://npmmirror.com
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
    npm ci --loglevel=verbose --no-audit --ignore-scripts

# 应用源码（.dockerignore 排除 node_modules，不覆盖上一步安装结果）
COPY frontend /app/frontend

RUN node scripts/copy-fontawesome.mjs

# VITE_API_BASE: 嵌入到 import.meta.env（构建时确定，不是运行时）。
ARG VITE_API_BASE=/api
ENV VITE_API_BASE=${VITE_API_BASE}

# 静态构建（一次编译，运行时只需 serve，内存从 1.5GB 降到 ~100MB）
RUN npx vite build

EXPOSE 5173

# vite preview serve dist/ 静态文件。stderr 抑制避免容器关闭时
# "ws proxy error: getaddrinfo ENOTFOUND api" 污染终端。
CMD npx vite preview --host 0.0.0.0 --port 5173 2>/dev/null
