# 前端架构与实现说明

本文面向维护者，说明 `frontend/` 的结构、阅读页核心机制、缓存与部署策略，以及修改时必须遵守的约束。使用与部署方式见 [README](../README.md)，版本变化见 [UPDATE.md](../UPDATE.md)。

适用版本：`v1.19`

## 1. 总体结构

```text
frontend/
├── design/                      # 设计源文件（不进入构建产物，Docker 构建上下文已排除）
│   └── icon-source.png          # 1254×1254 头像原图，派生各尺寸图标
├── public/                      # 原样拷贝到 dist 的静态资源
│   ├── favicon.png / apple-touch-icon.png / icon-192.png / icon-512.png
│   └── login-portrait.webp      # 登录页头像（256×256，约 28KB）
├── scripts/                     # 源码级静态回归脚本
├── src/
│   ├── api/                     # fetch 封装（client.ts）与各业务接口
│   ├── components/              # 业务组件（BookCover、目录抽屉等）与 ui/ 基础组件
│   ├── composables/             # 组合式函数（阅读页逻辑拆分于此）
│   ├── layouts/AppLayout.vue    # 顶栏、导航、用户菜单
│   ├── pages/                   # 登录、书架、详情、阅读、规则页（路由级懒加载）
│   ├── router/                  # 路由与鉴权守卫
│   ├── stores/                  # Pinia：auth / preferences / app-theme / booksCache
│   ├── styles/                  # 全局主题变量与 Tailwind 入口
│   ├── types/api.ts             # 与后端 Schema 对应的类型
│   └── utils/                   # 纯函数工具（均有单测）
├── index.html                   # 含首帧主题内联脚本
├── nginx.conf                   # 生产 Nginx：同源反代、缓存头、gzip_static
└── vite.config.ts               # Vue、PWA、预压缩插件与开发代理
```

### 1.1 不可破坏的约束

以下约束来自 [AGENTS.md](../AGENTS.md)，前端改动不得违反：

- 浏览器只用相对路径访问 `/api`、`/media/covers`、`/health`，不得引入运行时后端切换或跨域。
- 正文只按章节获取（`GET /api/books/{id}/chapters/{index}`），不得整本获取。
- 阅读位置以 `chapter_index + char_offset` 为准，`percent` 只用于展示。
- 不修改后端接口、数据库结构和字段语义；纯前端偏好只能存在浏览器本地。

## 2. 阅读页

`pages/ReaderPage.vue` 只负责装配与交互编排，核心逻辑拆分为：

| 模块 | 职责 |
| --- | --- |
| `utils/reader-content.ts` | 纯函数：标题裁剪、正文分块（含原文偏移）、偏移↔块二分定位、进度择新 |
| `composables/useReaderContent.ts` | 分块结果、超长章节分批挂载、基于 DOM 的进度测量与定位 |
| `composables/useReaderProgressSync.ts` | 进度内存态、localStorage 备份、云端节流同步、keepalive |
| `composables/useFixedVirtualList.ts` | 固定行高虚拟列表（阅读页目录与详情页目录共用） |
| `utils/virtual-range.ts` | 虚拟列表窗口计算纯函数 |

### 2.1 正文分块与原文偏移

章节正文 `content` 经两步处理：

1. `buildReaderChapterContentView`：若正文首行与章节标题相同则裁掉，记录 `trimmedPrefixLength`。
2. `buildReaderContentBlocks`：按 `<img>` 标签切分图片块，其余按单换行（`\r` 或 `\n`）切成段落块，去掉段首空白与全角缩进、段尾空白。

每个块都记录 `start`，即该块首个可见字符在**原始 `content`** 中的下标（图片块为 `<img` 标签位置）。这是进度测量的基础，坐标系与后端 `char_offset` 一致。

```ts
interface ReaderParagraphBlock { type: "paragraph"; content: string; start: number }
interface ReaderImageBlock { type: "image"; src: string; alt: string; start: number }
```

模板中 `<article ref="contentRef">` 的子元素与已挂载块一一对应（`<template v-for>` 不产生元素，末尾可能多一个分批哨兵），因此可以用下标直接取块对应的 DOM 元素。**修改正文模板时必须保持这一对应关系。**

### 2.2 进度测量与恢复（焦点线模型）

焦点线 = 视口顶部向下 `min(innerHeight × 0.32, 220px)`。测量与恢复使用同一条线，保证刷新后能回到同一位置。

- **测量** `measureViewportCharOffset()`：在已挂载块中二分查找第一个 `bottom > 焦点线` 的元素，按焦点线在该元素内的高度比例换算为 `block.start + round(段落字数 × 比例)`。
  - DOM 不可测（未挂载、节点已脱离文档）时返回 `null`，调用方保留上一次有效值，**不能当作 0**，否则会把进度写回章首。
- **恢复** `scrollToCharOffset(offset)`：二分查找 `start <= offset` 的最后一个块；若该块尚未挂载就扩展挂载窗口，再把块内对应高度滚到焦点线。偏移位于首块开头时直接回到页面顶部，让章节标题可见。

旧版"滚动比例 × 章节字数"的估算在图片、段间距和分批挂载下会漂移，已废弃（`utils/reader-window.ts` 已删除）。

### 2.3 排版变化时保持位置

- 字号、行高、字间距、段间距、阅读宽度、正文字体变化：以多源 `watch` + `flush: "pre"` 在 DOM 更新前测量偏移，更新后调用 `scrollToCharOffset` 恢复；切换到霞鹜文楷时等待 `document.fonts.ready`。
- 视口**宽度**变化（旋转屏幕、调整窗口）：以变化前最后一次测得的进度为锚点，尺寸稳定 180ms 后恢复。只响应宽度，移动端地址栏伸缩引起的高度变化不处理。
- 正文字体晚于首次定位加载完成时，若用户还没滚动，会自动重新定位一次。
- 程序触发的滚动期间（默认 420ms，平滑滚动 900ms）忽略滚动事件，避免把定位过程记成阅读进度。

### 2.4 超长章节分批挂载

正则零匹配时后端会降级为"全文"单章节，可能有上万段。`useReaderContent` 每批挂载 200 个块，哨兵元素进入视口附近（`rootMargin: 800px`）时追加下一批；块数不超过 200 的章节始终全量挂载。

挂载窗口在切章时以 `flush: "sync"` 立即重置，保证随后的定位扩展窗口不会被异步 watch 覆盖。

### 2.5 进度同步管线

```mermaid
flowchart LR
  A["滚动（rAF 合并）"] --> B["sessionProgress 内存态"]
  B --> C["localStorage 备份（停止滚动 300ms 后）"]
  B --> D["云端 PUT（5s 节流）"]
  E["visibilitychange / pagehide / beforeunload / 离开阅读页"] --> F["keepalive PUT"]
  D -->|成功| G["清除本地备份"]
  F -->|页面仍存活且成功| G
```

- 本地备份键：`reader:progress:{bookId}`（读取时兼容旧版 sessionStorage）。
- **加载时合并**：本地备份与云端进度取 `updated_at` 较新的一份（`pickNewestProgress`），与后端 last-write-wins 语义一致。本地备份只在未成功同步时存在。
- URL 带 `chapterIndex` 时打开该章；合并进度恰好在该章时恢复其 `char_offset`，否则从章首开始。
- keepalive 请求发出即乐观标记为已保存，避免 `visibilitychange` 与 `pagehide` 连续触发时重复 PUT；失败时静默（不冒泡为全局错误提示）并重置标记，本地备份保留到下次加载。
- 只有发生过实际阅读行为（滚动、切章）才会在离开时上报，单纯打开不会覆盖其他设备的进度。

### 2.6 章节预取

正文请求经 `fetchChapterContent` 走一个按 LRU 管理的内存缓存（最多 5 章，缓存的是 Promise，并发请求天然去重）。章节打开后在 `requestIdleCallback`（不支持时 800ms 延时）中预取下一章；切换书籍或离开阅读页时清空。

### 2.7 交互与布局

| 场景 | 桌面（> 980px） | 移动（≤ 980px） |
| --- | --- | --- |
| 工具区 | 左侧竖向工具栏 + 右侧进度卡片，常驻 | 点击正文呼出：顶部实心通栏（按钮 + 当前章节名）+ 底部实心进度栏 |
| 目录 | 左侧抽屉 + 遮罩 | 同左 |
| 阅读设置 | 右侧面板，透明遮罩（正文可见） | 底部弹层，最高 58dvh，焦点线附近正文始终可见 |
| 点击翻页 | — | 可选：左/右三分之一翻一屏（保留 96px 重叠），中间切换工具栏 |

- 抽屉打开时给 `<html>` 加 `reader-scroll-locked`（`overflow: hidden`），列表与面板设 `overscroll-behavior: contain`，防止滚动穿透改动阅读进度。`html { scrollbar-gutter: stable }` 保证锁定时页面宽度不变、正文不重排。
- 阅读偏好通过一个 `Proxy` 透传到 `preferencesStore.reader`：读取走 store 响应式，写入走 `patchReader`（归一化 + 450ms 防抖保存）。不要再引入本地副本与双向 deep watch。

## 3. 虚拟列表

`useFixedVirtualList(items, { itemHeight, gap, overscan })` 适用于固定行高的列表：

- 模板约定：滚动容器绑定 `containerRef` 与 `@scroll="onScroll"`；容器内放一个 `display: grid; gap: …` 的轨道元素绑定 `:style="trackStyle"`，在轨道内 `v-for` `visibleItems`（`{ item, index }`）。
- 轨道上下用 `padding` 占位，总高 = `总数 × (行高 + 间距) − 间距`，与真实列表一致。
- 未测量到容器高度时用窗口高度兜底，首帧不会挂载全部项。
- `scrollToIndex(index, "center")` 直接计算 `scrollTop`，无需等待元素渲染。

当前使用方与常量：

| 使用方 | 行高 | 间距 | CSS 位置 |
| --- | --- | --- | --- |
| 阅读页目录 | `CATALOG_ITEM_HEIGHT = 72` | `CATALOG_ITEM_GAP = 10` | `.reader-catalog__item` / `.reader-catalog__track` |
| 详情页目录 | `70` | `2` | `.chapter-catalog-list__item` / `.chapter-catalog-list` |

> [!IMPORTANT]
> 修改目录条目的高度、内边距或间距时，必须同步脚本中的常量，否则窗口计算与滚动定位会错位。

## 4. 状态与本地存储

### 4.1 Pinia Store

| Store | 说明 |
| --- | --- |
| `auth` | 登录态。已登录用户信息缓存在本地：有 token 且有缓存时立即放行路由，后台调用 `/api/auth/me` 校验；401 由全局 `unauthorizedHandler` 清理并跳登录，网络错误则保留缓存（可离线使用）。无缓存时才显示启动层，且延迟 300ms 出现。 |
| `preferences` | 服务端用户偏好（阅读 + 书架）。`flushPendingPatch` 会等待在途请求结束后补发期间累积的改动；在途请求返回时若还有待发改动，保留本地新值，不被旧响应覆盖。 |
| `app-theme` | 全局明暗主题，同步 `body.app-theme--*`、`html[data-theme]` 与 `theme-color`。 |
| `booksCache` | 书籍详情与章节目录的 5 分钟内存缓存，值经 `markRaw` 避免深层代理。 |

### 4.2 localStorage 键

| 键 | 内容 | 是否同步到服务端 |
| --- | --- | --- |
| `uika_book/token` | 访问令牌 | 否 |
| `uika_book.auth-user` | 上次校验通过的用户信息 | 否 |
| `uika_book.app-theme` | 全局明暗主题 | 否 |
| `uika_book.preferences` | 阅读偏好的兼容兜底副本 | 主数据在服务端 |
| `uika_book.bookshelf-view` | 书架视图（海报 / 列表） | 否 |
| `uika_book.reader.tap-paging` | 点击翻页开关（`1` / `0`） | 否 |
| `reader:progress:{bookId}` | 未同步成功的阅读进度备份 | 同步成功后删除 |

## 5. 静态资源、缓存与部署

### 5.1 PWA（`vite.config.ts`）

- **预缓存**：仅 `js / css / html / ico / svg` 加 `favicon.png`、`apple-touch-icon.png`，约 700KB。
  - manifest 的 192/512 图标不预缓存（`includeManifestIcons: false`），仅在安装 PWA 时由浏览器拉取。
  - 不要把 `png` 或 `woff2` 加回 `globPatterns`：前者会带上大图，后者会预缓存数百个字体分片（约 10MB）。
- **运行时缓存**：
  - `/assets/*.woff2`：CacheFirst，最多 400 条、1 年。
  - `/media/covers/*`：StaleWhileRevalidate，最多 300 条、30 天（封面 URL 不带版本号，需要能刷新）。
- API 响应不缓存。

### 5.2 字体

霞鹜文楷通过 npm 包 `lxgw-wenkai-webfont` 自托管，只在 `ReaderPage.vue` 中引入正文常规体与标题粗体两套 CSS。字体按 `unicode-range` 切分，浏览器只下载页面实际用到的分片，非阅读页不加载。

### 5.3 首帧主题

`index.html` 内联脚本在首帧前读取 `uika_book.app-theme`（或旧版偏好中的 `theme`），设置 `html[data-theme]`、`color-scheme` 与 `theme-color`；内联样式按 `data-theme` 设置根背景色，避免浅色用户启动闪黑、深色用户安全区域露白。修改主题色时需同步 `index.html`、`styles/index.css`、`stores/app-theme.ts` 与 `vite.config.ts` 的 manifest。

### 5.4 Nginx（`nginx.conf`）

| 路径 | 策略 |
| --- | --- |
| `index.html`、`sw.js`、`registerSW.js`、`manifest.webmanifest`、`workbox-*.js` | `no-store`，确保发版后立即生效 |
| `/assets/` | `public, max-age=31536000, immutable`（文件名带内容 hash） |
| `/api/`、`/media/covers/`、`/health` | 反代到后端容器 |
| 文本类资源 | 构建期由 `precompress` 插件生成 `.gz`，`gzip_static on` 直接发送；其余走动态 gzip |

### 5.5 图标

图标均由 `design/icon-source.png` 派生，原图不进入 `public/`。新增尺寸时用该原图导出到 `public/`，并在 `vite.config.ts` 的 manifest 中登记。

## 6. UI 约定

- **按钮层级**：每个区域只有一个 `default` 主按钮；次要操作用 `outline` 或图标按钮（`size="icon"`，必须带 `aria-label` 和 `title`）；危险操作用危险色描边（`bookshelf-danger-btn` / `rule-action--danger`）。`ghost` 自带浅底色与悬停边框；触屏设备上 `sm` 和 `icon` 尺寸自动提升到 40px。
- **弹窗**：`DialogContent` 默认在右上角渲染关闭按钮，`DialogHeader` 预留右侧空间；必须显式选择的确认类弹窗传 `:show-close="false"`。
- **自定义抽屉**：必须提供关闭按钮、Esc 关闭（document 捕获阶段监听）和可点击遮罩；移动端面板宽度不得占满屏幕。
- **封面**：`BookCover` 在无封面时按书名生成色相渐变，显示首字与书名（跳过【】等前缀）；宽度不足 110px 时只保留首字（容器查询）。
- **可点击卡片**：使用 `role="link"`、`tabindex="0"` 与 `@keydown.enter.self`，保证键盘可达。

## 7. 测试与验证

```bash
cd frontend
npm run typecheck                          # vue-tsc，含 .spec.ts
npm run test                               # Vitest（node 环境）
npm run build                              # 生产构建 + PWA + .gz 预压缩
node scripts/verify-ui-fixes.mjs           # 书架响应式等源码级回归
node scripts/verify-reader-page-layout.mjs # 阅读正文与目录抽屉布局回归
```

| 测试文件 | 覆盖 |
| --- | --- |
| `utils/__tests__/reader-content.spec.ts` | 标题裁剪、分块偏移、二分定位、测量/定位互逆、进度择新 |
| `utils/__tests__/virtual-range.spec.ts` | 虚拟窗口边界与居中滚动 |
| `stores/__tests__/preferences.spec.ts` | 在途请求期间的改动补发、旧响应不覆盖本地新值 |
| `api/__tests__/client.spec.ts` 等 | 请求封装、通知、SW 更新、请求守卫、格式化 |

阅读进度、排版保持位置、抽屉滚动锁定等依赖真实布局的行为没有 DOM 单测，改动后请在浏览器中按以下清单手动验证（桌面与 390px 宽各一次）：

1. 滚动若干屏后刷新，回到同一段落。
2. 调整字号后，焦点线附近的文字保持不动。
3. 打开目录：当前章居中；滚动列表到底，正文不跟着滚动。
4. "下一章"从章首开始，标题可见。
5. 移动端点击正文：顶部与底部工具栏实心，不透出正文。

## 8. 发布

```bash
docker compose up -d --build frontend
```

只改前端时可以只重建 `frontend` 服务。发版后已安装的 PWA 会在下次导航时更新，阅读页内不打断（离开阅读页后刷新）；如果仍显示旧版，强制刷新或注销旧 Service Worker。
