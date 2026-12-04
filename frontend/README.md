# Frontend

初华的书前端基于 Vue 3 + Vite + TypeScript，负责登录、书架、书籍详情、阅读页和目录规则管理。

架构细节（阅读进度模型、缓存策略、虚拟列表约定、UI 规范与手动验证清单）见 [docs/FRONTEND.md](../docs/FRONTEND.md)。

## 技术栈

- Vue 3、Vue Router、Pinia
- Vite 6、TypeScript、vue-tsc
- Shadcn Vue 风格组件（Reka UI）、Tailwind CSS、Lucide Icons
- vite-plugin-pwa（Workbox）
- Vitest
- 霞鹜文楷 `lxgw-wenkai-webfont`（自托管，仅阅读页加载）

## 本地开发

要求 Node.js 22+（与 Dockerfile、CI 一致）。先启动后端（默认 `http://localhost:8000`），再：

```bash
npm ci
npm run dev
```

Vite 开发服务器运行在 `http://localhost:24412`，并把 `/api`、`/media/covers`、`/health` 代理到 `http://127.0.0.1:8000`。浏览器只使用同源相对路径，不需要也不允许配置其他后端地址。

## 常用命令

```bash
npm run dev         # 开发服务器
npm run typecheck   # vue-tsc 类型检查（含测试文件）
npm run test        # Vitest 单元测试
npm run build       # 生产构建：类型检查 + Vite 构建 + PWA + .gz 预压缩
npm run preview     # 预览生产构建

node scripts/verify-ui-fixes.mjs           # 源码级 UI 回归
node scripts/verify-reader-page-layout.mjs # 阅读页布局回归
```

## 目录说明

| 路径 | 说明 |
| --- | --- |
| `src/api/` | `client.ts` 统一封装 fetch、超时、401 处理与错误结构；其余为各业务接口 |
| `src/components/` | 业务组件（`BookCover`、`ChapterCatalogModalDrawer` 等）与 `ui/` 基础组件 |
| `src/composables/` | `useReaderContent`、`useReaderProgressSync`、`useFixedVirtualList`、`useContinueReading` 等 |
| `src/layouts/` | 应用外壳（顶栏、导航、用户菜单） |
| `src/pages/` | 路由页面，均为懒加载 |
| `src/router/` | 路由表与鉴权守卫 |
| `src/stores/` | `auth`、`preferences`、`app-theme`、`booksCache` |
| `src/utils/` | 正文分块、虚拟窗口、通知、格式化、token 等纯函数工具 |
| `src/types/` | 与后端 Schema 对应的类型 |
| `public/` | PWA 图标与登录页头像 |
| `design/` | 图标设计原图，不进入构建产物 |

## 部署

生产环境由 `Dockerfile` 构建静态产物并交给 Nginx（`nginx.conf`）托管，同时反向代理 `/api/`、`/media/covers/`、`/health` 到后端容器：

```bash
# 在仓库根目录
docker compose up -d --build frontend
```

发版后若看到旧界面，强制刷新或在开发者工具中注销旧 Service Worker。

## 联调排查

- 登录提示"无法连接到同源后端"：检查后端是否启动，以及 Vite proxy / Nginx 反代是否完整转发三条路径。
- 阅读位置异常：进度以 `chapter_index + char_offset` 为准，本地未同步的备份存放在 `localStorage` 的 `reader:progress:{bookId}`，打开书时与云端按 `updated_at` 取较新的一份。
- 阅读设置以服务端用户偏好为主，`localStorage` 中的 `uika_book.preferences` 仅作兼容兜底；"点击翻页"与书架视图只保存在当前浏览器。
