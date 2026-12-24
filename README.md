# Teemii Local

基于 [dokkaner/teemii](https://github.com/dokkaner/teemii) 深度改造的**纯本地直读自托管漫画阅读器**——移除外部源站与刮削器依赖，重构为单进程、单容器、单端口（`8080`）的轻量架构，开箱即用于 NAS、家用服务器或任意支持 Docker 的主机。

## 核心特性

- **就地直读，不复制不解压**
  - 原生支持 `.cbz` / `.zip`、`.cbr` / `.rar`（含 RAR5）、`.cb7` / `.7z` 以及**纯图片文件夹**（`jpg / jpeg / png / gif / webp / avif / jxl / bmp`）。
  - 仅按需读取压缩包内单页与生成本地 WebP 封面/缩略图缓存，不破坏原始目录结构，支持 `:ro` 只读挂载。
  - 支持读取压缩包或目录内的 `ComicInfo.xml` 元数据，并可在页面内手动编辑漫画元数据。
- **单容器 · 单端口部署**
  - 前端静态产物与后端 API、Socket.IO 统一由同一个 Node 进程在 `8080` 端口托管，不再需要拆分成双容器或额外配置 Nginx。
  - 内置官方 `unrar`、`7zip` 与 `bsdtar`，提供 `linux/amd64` 与 `linux/arm64` 多架构镜像。
- **清爽的阅读与管理体验**
  - **目录管理**：内置服务端目录浏览弹窗、添加后自动扫描、实时进度显示、归档状态筛选分页、重建全部封面；移除目录支持「保留阅读进度并隐藏」或「彻底清理索引与缓存」两种模式。
  - **书库浏览**：默认进入自适应 `2:3` 封面网格，顶部常驻实时搜索、阅读状态筛选（全部 / 未读 / 在读 / 已读）与多维排序（标题 / 最近添加 / 最近阅读 / 年份）。
  - **沉浸式阅读器**：支持单页 / 双页 / 长条模式、LTR / RTL 阅读方向、多种缩放适配、键盘方向键翻页、无缝切换上下话，阅读偏好自动持久化到浏览器本地。
  - **设置与运维**：亮色 / 深色双主题（纸墨 + 碳墨统一青黛色盘）、中英文双语、可选账号密码鉴权、数据库与配置一键备份 / 下载 / 恢复 / 删除、中文定时任务面板与运行日志查看。

---

## 快速部署（Docker）

### 方式一：Docker Compose（推荐）

准备 `docker-compose.yml`（仓库根目录已附带完整模板）：

```yaml
services:
  teemii:
    image: ghcr.io/morecsharp/teemii:latest
    container_name: teemii
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - ./data:/data
      # 将本地漫画目录以只读方式挂载进容器，可挂载多个目录
      - /path/to/your/manga:/manga:ro
    environment:
      - TZ=Asia/Shanghai
      - TEEMII_SCAN_CRON=*/10 * * * *
```

启动服务：

```bash
docker compose up -d
```

打开浏览器访问 `http://<你的设备IP>:8080`，进入左侧 **目录** 页面，点击 **浏览…** 选择 `/manga` 并添加，即可自动开始扫描入库。

### 方式二：Docker CLI

```bash
docker run -d \
  --name teemii \
  --restart unless-stopped \
  -p 8080:8080 \
  -e TZ=Asia/Shanghai \
  -v $(pwd)/data:/data \
  -v /path/to/your/manga:/manga:ro \
  ghcr.io/morecsharp/teemii:latest
```

### 方式三：本地源码构建

```bash
git clone https://github.com/MoreCsharp/teemii.git
cd teemii
docker build -t teemii-local .
docker run -d --name teemii -p 8080:8080 -v $(pwd)/data:/data -v /path/to/manga:/manga:ro teemii-local
```

---

## 环境变量说明

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `EXPRESS_PORT` | `8080` | 统一监听端口（同时托管 Web 界面、`/api` 与 Socket.IO） |
| `TEEMII_DATA_PATH` | `/data` | SQLite 数据库、配置、备份、日志与封面缓存目录 |
| `TEEMII_FRONTEND_DIST` | `/app/frontend-dist` | 前端构建产物路径 |
| `TEEMII_SCAN_CRON` | `*/10 * * * *` | 定时自动扫描本地目录的 Cron 表达式 |
| `TEEMII_UNRAR_CONCURRENCY` | `4` | `unrar` 并发子进程上限 |
| `TEEMII_7Z_CONCURRENCY` | `4` | `7z` / `bsdtar` 并发子进程上限 |
| `VIPS_NOVECTOR` | `1` | 关闭 libvips 矢量重采样，规避部分 CPU 下缩略图异常白屏 |
| `TZ` | `Asia/Shanghai` | 时区设置 |

---

## 自动构建与镜像发布

仓库配置了 GitHub Actions 工作流（`.github/workflows/docker-publish.yml`）：

- 推送到 `master` 分支会自动构建 `linux/amd64` + `linux/arm64` 多架构镜像并发布至 `ghcr.io/morecsharp/teemii:latest`。
- 推送语义化版本标签（如 `v1.0.0`）会自动同步发布对应版本标签。
- 支持在 GitHub Actions 页面通过 **Run workflow** 手动触发构建。

> 首次发布后，如需让其他主机免登录拉取镜像，可在 GitHub 仓库右侧 **Packages → teemii → Package settings** 中将镜像可见性设为 **Public**。

---

## 本地开发运行

前置依赖：Node.js 20+、`unrar`、`7zip`（或 `libarchive-tools`）。

```bash
# 1. 构建前端
cd app
npm install
npm run build

# 2. 启动后端（单端口同时托管 app/dist）
cd ../server
npm install
TEEMII_DATA_PATH=../data EXPRESS_PORT=8080 TEEMII_FRONTEND_DIST=../app/dist node server.js
```

---

## 致谢与协议

- 本项目基于 [dokkaner/teemii](https://github.com/dokkaner/teemii) 改造，感谢原作者的出色工作。
- 开源协议沿用 [MIT License](./LICENSE)。
