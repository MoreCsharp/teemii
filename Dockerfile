# syntax=docker/dockerfile:1

########## Stage 1: 前端构建 ##########
FROM --platform=$BUILDPLATFORM node:20-bookworm-slim AS frontend-builder

ARG BUILD_DATE
ARG VERSION=local
ARG TEEMII_VERSION=0.8.2

LABEL org.opencontainers.image.title="teemii-local" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.created="${BUILD_DATE}"

WORKDIR /src

# 仅拷贝前端依赖清单，利用镜像层缓存
COPY app/package.json app/package-lock.json ./

# 构建产物不依赖镜像源可变性，这里用官方源安装前端依赖
RUN npm install --no-audit --no-fund --registry=https://registry.npmjs.org

# 注意：故意不拷贝 app/.env.local —— 其中的 VITE_API_HOST/VITE_SOCKET_IO_URL 指向
# localhost:3000/1555，只对本地 Vite dev server 代理有意义，打包进镜像会污染生产构建。
# 生产构建全部走同源相对路径（/api 与 window.location.origin 的 Socket.IO）。
COPY app/index.html app/vite.config.js app/postcss.config.js app/tailwind.config.js app/jsconfig.json ./
COPY app/public ./public
COPY app/src ./src

RUN npm run build


########## Stage 2: 后端依赖安装（含原生模块编译） ##########
FROM node:20-bookworm-slim AS backend-builder

WORKDIR /app/server

# sqlite3（node-gyp）编译需要：python3 / setuptools / make / g++
RUN apt-get update && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      python3 \
      python3-setuptools \
      make \
      g++ \
      ca-certificates && \
    rm -rf /var/lib/apt/lists/* /root/.npm

COPY server/package.json server/package-lock.json ./

# pino / pino-pretty 已在 dependencies 中，--omit=dev 也可正常启动。
# 不要加 --ignore-scripts：sqlite3 依赖 install 脚本拉取/编译原生 binding。
RUN npm install --omit=dev --no-audit --no-fund --registry=https://registry.npmjs.org

COPY server/server.js ./server.js
COPY server/src ./src
COPY server/migrations ./migrations
COPY server/public ./public


########## Stage 3: 运行时（单容器单端口 8080） ##########
FROM node:20-bookworm-slim AS runtime

ARG BUILD_DATE
ARG VERSION=local

LABEL org.opencontainers.image.title="teemii-local" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.created="${BUILD_DATE}"

# Debian bookworm 需要启用 non-free 才能装官方 unrar（unrar-free 列 RAR5 条目错误，不可用）。
# bookworm 用 deb822 格式（/etc/apt/sources.list.d/debian.sources），也兼容旧式 /etc/apt/sources.list。
# Components 可能已含 non-free（如 bookworm-security），用条件判断避免重复追加。
RUN if [ -f /etc/apt/sources.list.d/debian.sources ]; then \
      sed -i -E '/^Components: .*main/ { /non-free/! s/$/ non-free non-free-firmware/ }' \
        /etc/apt/sources.list.d/debian.sources; \
    fi && \
    if [ -f /etc/apt/sources.list ]; then \
      sed -i -E 's/^(deb|deb-src) ([^ ]+) ([^ ]+) ([^ ]+)$/\1 \2 \3 \4 non-free non-free-firmware/' \
        /etc/apt/sources.list; \
    fi && \
    apt-get update && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ca-certificates \
      unrar \
      "7zip" \
      libarchive-tools \
      tzdata && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app/server

COPY --from=backend-builder /app/server ./
COPY --from=frontend-builder /src/dist /app/frontend-dist

RUN mkdir -p /data

# 单端口托管：Socket.IO 复用 Express 的 http server（不设 SOCKET_IO_PORT）
ENV NODE_ENV=production \
    EXPRESS_PORT=8080 \
    TEEMII_DATA_PATH=/data \
    TEEMII_FRONTEND_DIST=/app/frontend-dist \
    VIPS_NOVECTOR=1

EXPOSE 8080

VOLUME ["/data"]

CMD ["node", "server.js"]
