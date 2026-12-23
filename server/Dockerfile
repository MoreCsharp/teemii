# syntax=docker/dockerfile:1

# Teemii 后端镜像（纯本地版）
#
# 只保留后端服务需要的东西：已移除 puppeteer/chromium、waifu2x-ncnn-vulkan、imagemagick。
# 归档读取改为调用系统命令行工具：
#   - zip/cbz  -> yauzl（纯 JS）
#   - rar/cbr  -> 官方 unrar（Debian non-free；注意 unrar-free 列 RAR5 条目会出错，不可用）
#   - 7z/cb7   -> 7z（7zip 包）或 bsdtar（libarchive-tools）
#   - 纯图片目录 -> 直读目录
#
# 单容器部署请用仓库根目录的 Dockerfile（会把前端构建产物一起打进来，单端口 8080）。
FROM node:20-bookworm-slim AS build-stage

ARG BUILD_DATE
ARG VERSION=local
ARG TEEMII_VERSION

LABEL build_version="dokkaner.io version:- ${VERSION} Build-date:- ${BUILD_DATE}"
LABEL maintainer="dokkaner"

WORKDIR /app/server

# sqlite3（node-gyp）编译依赖
RUN apt-get update && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      python3 \
      python3-setuptools \
      make \
      g++ \
      ca-certificates && \
    rm -rf /var/lib/apt/lists/*

COPY package*.json ./

# pino / pino-pretty 已在 dependencies 中，--omit=dev 也能正常启动
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

############ 运行时 ############
FROM node:20-bookworm-slim AS runtime

ARG BUILD_DATE
ARG VERSION=local
ARG TEEMII_VERSION

LABEL build_version="dokkaner.io version:- ${VERSION} Build-date:- ${BUILD_DATE}"
LABEL maintainer="dokkaner"

# 启用 Debian non-free 才能装官方 unrar；同时装 7zip（7z）与 libarchive-tools（bsdtar）
# bookworm 用 deb822 格式（debian.sources），也兼容旧式 sources.list；Components 用条件判断避免重复追加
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

COPY --from=build-stage /app/server ./

RUN mkdir -p /data

# 单端口托管：Socket.IO 复用 Express 的 http server（不设 SOCKET_IO_PORT）
ENV EXPRESS_PORT=8080 \
    TEEMII_DATA_PATH=/data \
    TEEMII_FRONTEND_DIST=/app/frontend-dist \
    VIPS_NOVECTOR=1 \
    NODE_ENV=production

VOLUME ["/data"]
EXPOSE 8080

CMD ["node", "server.js"]
