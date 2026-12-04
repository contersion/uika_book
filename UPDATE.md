# 更新日志

本文记录面向使用者的主要变化。历史版本中的运行地址和构建产物哈希不再保留；当前部署方式以 [README.md](./README.md) 和仓库配置为准。

## v1.19 — 2026-12-04

UI 与交互优化（纯前端，后端接口与数据结构不变）。

- **阅读页（手机）**：工具条改为实心顶部通栏（含当前章节名），底部进度栏不再透出正文；设置改为底部弹层（桌面端为右侧无遮罩面板），调节时可实时看到正文；抽屉打开时锁定页面滚动，避免双滚动条与误更新进度；新增可选"点击翻页"（本地偏好，默认关闭）。
- **目录**：详情页目录高亮"上次读到"并自动居中；移动端抽屉增加关闭按钮、Esc 关闭与左侧可点击遮罩；所有弹窗统一右上角关闭按钮（确认类弹窗除外）。
- **启动**：缓存已登录用户，打开页面不再闪"正在恢复登录状态"，后台校验会话；离线时可继续使用。
- **书架**：无封面书籍按书名生成不同配色与书名封面（跳过【】前缀）；顶部新增"继续阅读"横幅；搜索实时过滤；次要操作收进"⋯"菜单，卡片操作改为图标按钮，删除统一为危险色描边；未读书籍不再显示空进度条。
- **详情页**：去掉重复的进度/作者/简介信息与 Book ID；进度显示上次读到的章节名；手机端小封面与书名并排、操作按钮保持首屏，滚动后底部常驻"目录 / 继续阅读"。
- **规则页**：长正则换行展示；"应用到书""编辑""删除"按钮样式统一。
- **全局**：ghost 按钮增加可见底色与悬停边框，触屏设备小按钮至少 40px；顶栏 logo 与用户菜单改为可键盘操作的按钮（用户菜单支持 Esc 关闭）；窄屏隐藏英文副标题；书架卡片支持键盘聚焦。

## v1.18 — 2026-12-04

纯前端优化，后端接口、数据库结构与 `chapter_index + char_offset` 进度语义不变。

### 阅读体验

- **进度按段落精确定位**：正文分块时记录每段在原始章节文本中的偏移，测量与恢复都以同一条焦点线二分定位到段落，取代旧版"滚动比例 × 字数"估算；图片、段间距、超长章节分批挂载下不再漂移。
- **改字号/行高/宽度、旋转屏幕后保持阅读位置**；正文字体晚于定位加载完成时自动重新定位。
- **空闲时预取下一章**（内存 LRU 5 章），切章无等待。
- **本地备份与云端进度按 `updated_at` 择新**，与后端 last-write-wins 一致。
- 书籍详情页目录虚拟化；阅读页目录改用通用固定行高虚拟列表，打开即居中当前章，不再依赖延时重试。

### 缺陷修复

- 偏好保存请求在途时的改动不再滞留未发，旧响应不再把滑块"拉回"。
- 页面隐藏时的 keepalive 进度上报失败不再弹出全局错误提示，且不再重复 PUT。
- "将于 N 秒内自动同步"文案与实际节流间隔一致。

### 性能与部署

- PWA 预缓存从约 3MB 降至约 670KB：`icon-source.png` 移出 `public/`（改存 `frontend/design/`），登录页头像改用 28KB 的 `login-portrait.webp`，manifest 大图标不再随 SW 预缓存；封面与字体改走运行时缓存。
- 霹鹜文楷改为自托管（`lxgw-wenkai-webfont`，仅正文 400 / 标题 700），只在阅读页按 unicode-range 按需加载，不再因 jsdelivr 阻塞首屏。
- 首帧内联主题脚本（`html[data-theme]`），消除浅色主题启动闪黑。
- 拖动阅读设置滑块不再反复触发整页样式重算；章节列表改 `shallowRef` / `markRaw`。
- Nginx：`/assets/` 缓存 1 年、构建期预压缩 `.gz` + `gzip_static`、补全 `gzip_types`。
- `ReaderPage.vue` 拆出 `useReaderContent`、`useReaderProgressSync`、`useFixedVirtualList` 与 `utils/reader-content.ts`。

### 测试与验证

- 前端 `vue-tsc -b`、`vitest run`（8 个测试文件 43 项）、`vite build`、`verify-ui-fixes.mjs`、`verify-reader-page-layout.mjs` 全部通过。
- `docker compose up -d --build frontend` 部署成功，浏览器实测登录、阅读、刷新恢复位置、改字号保持位置、目录虚拟列表与切章均正常。

## v1.17 — 2026-10-29

本版将全站前端重构为「初华（Uika）星空印象色」二次元轻小说文库风格，并同步完成前后端主题色对齐、书架作者搜索、章节读取 LRU 缓存与 Nginx/PWA 缓存策略优化。后端 API 路由、数据库表结构与 `chapter_index + char_offset` 阅读进度语义保持不变。

### 二次元（初华星空印象色）UI 重构

- **色彩体系升级**：以星空薰衣草紫（浅色 `#7C5CE6` / 深色 `#A78BFA`）为主色、璀璨香槟星光金（浅色 `#D49B35` / 深色 `#F0C265`）为点缀色，全面替换 `styles/index.css`、`tailwind.config.js`、`index.html`、`vite.config.ts` 与 `stores/app-theme.ts` 中的主题变量及 PWA 状态栏色。
- **UI 与阅读正文字体双轨分离**：在 `stores/preferences.ts` 中拆分 `--font-sans`（UI 现代几何圆体）与 `--reader-font-family`（阅读正文独立使用霞鹜文楷或系统字体），修改阅读器字体不再污染全站按钮、导航与弹窗排版。
- **书架「海报网格 + 详细列表」双视图**：新增视图模式切换器（默认 3:4 轻小说海报网格视图，状态持久化至 `localStorage`），配合毛玻璃分组胶囊 Tab、星芒徽章与立体书脊光影封面组件 `BookCover.vue`。
- **登录页、详情页、规则页与全局壳层翻新**：登录页升级为动态星光极光背景 + 轻小说文库概念卡片；顶栏改为悬浮胶囊毛玻璃导航；详情页升级为毛玻璃 Hero 横幅并将底部暴露的服务端容器路径替换为“平均每章字数”；规则页升级为星光正则工坊卡片。
- **阅读页毛玻璃浮动工具区 + 护眼纸张**：顶部状态条、桌面左右浮动工具岛、底部移动端动作栏及目录/设置抽屉全部升级为二次元毛玻璃胶囊质感，阅读纸张采用护眼微紫羊皮纸（浅色 `#F5F3FA`/`#FCFBF9`）与深邃星夜底（深色 `#0D0B14`/`#151221`），滚动模型、虚拟目录高度与进度同步几何零改动。

### 前后端体验与性能优化

- **前后端默认主题色对齐与旧数据自动迁移**：后端 `schemas/preferences.py` 与 `services/preferences.py` 默认 `theme_color` 统一为 `#7C5CE6`，前后端归一化逻辑自动将历史默认色（`#9a6238`、`#f4a4b4`）平滑迁移为 `#7c5ce6`。
- **书架支持按作者名搜索**：`list_user_books` 关键词匹配扩展为同时检索 `Book.title`、`Book.author` 与 `Book.file_name`。
- **章节读取 LRU 缓存加速**：`services/books.py` 新增基于 `(file_path, st_mtime_ns, encoding)` 的 `@lru_cache(maxsize=4)` 文本缓存，同一本书连续翻章直接内存切片，避免每次翻页重复读取与解码整本 TXT；`save_book_chapters` 改为 `db.add_all` 批量入库。
- **PWA / Nginx 缓存策略根治**：`frontend/nginx.conf` 对 `index.html`、`sw.js`、`registerSW.js`、`manifest.webmanifest`、`workbox-*.js` 强制设置 `Cache-Control: no-store, no-cache, must-revalidate`，并为 `/api/` 设置 300s 代理超时；Workbox 启用 `cleanupOutdatedCaches`、`clientsClaim` 与 `skipWaiting`。
- **工程清理**：`frontend/tsconfig.node.json` 补齐 `"noEmit": true`，清理历史遗留的 `vite.config.js`、`vite.config.d.ts` 及空目录。

### 测试与验证

- 后端 `pytest -q`：`108 passed`。
- 前端 `npm run typecheck`、`npm run test`（6 个测试文件 36 项单测）、`npm run build`：全部通过。
- 前端静态回归脚本 `verify-ui-fixes.mjs` 与 `verify-reader-page-layout.mjs`：全部通过。
- `docker compose up -d --build`：前后端镜像构建并启动成功，`/health` 与 `sw.js` `no-cache` 响应头验证通过。

## v1.16 — 2026-08-13

本版修复 Windows 风格 TXT 首次导入后章节正文边界逐渐错位的问题。后端 API、数据库结构、章节规则格式以及 `chapter_index + char_offset` 阅读进度语义均未改变。

### 章节 offset 一致性

- 修复首次上传与手动重新解析使用不同文本坐标的问题：上传解码曾保留 `CRLF`，而重新解析和章节读取会通过 Python universal newline 将其转换为 `LF`。
- TXT 解码后现在先将 `CRLF` 和纯 `CR` 统一为 `LF`，再进行字数统计、章节切分和文件保存。
- 规范化书籍文件显式按 UTF-8、LF 写入，避免 Windows 与 Linux 的平台换行行为影响章节 offset。
- 重新解析会使用同一换行规范化策略；章节正文读取继续按 Python Unicode 字符位置读取，因此首次解析、保存后读取和同规则 reparse 的 `start_offset/end_offset` 保持一致。

### 兼容性与升级提示

- 已验证 UTF-8、UTF-8 BOM、GBK、UTF-16，以及 LF、CRLF、纯 CR 换行。
- 内置中文规则、自定义 Regex、单章节全文降级和手动重新应用目录规则保持可用。
- 已经以错误 offset 导入的旧书不会自动重写章节记录；升级后对受影响书籍重新应用一次原目录规则即可修复。

### 测试与验证

- 新增章节边界 API 回归测试，覆盖首次上传立即读取、默认规则、同规则 reparse 前后一致，以及不同编码和换行组合。
- `pytest -q`：`108 passed`。
- Python 编译检查与 `git diff --check`：通过。

## v1.15 — 2026-07-20

本版是一次系统性的安全、稳定性与工程化修复（全过程记录在根目录 `FIX.md`，共 24 项）。后端 API 路由、数据库表结构、章节加载方式和阅读进度字段语义均未改变；已有书籍、规则与阅读进度数据不受影响。

### 安全与数据

- 生产模式（`DEBUG=false`）下检测到默认 `SECRET_KEY` 或默认管理员密码时，启动日志会明确告警；根 `.env.example` 的 `SECRET_KEY` 改为留空并附生成指引。
- 书籍上传和封面上传新增应用层大小限制（默认 100MB / 10MB，可用 `MAX_UPLOAD_SIZE_MB`、`MAX_COVER_SIZE_MB` 调整），超限返回 413。
- 删除书籍改为先提交数据库删除、再尽力清理本地文件，避免文件删除失败留下"记录指向丢失文件"的不一致。
- 新增备份脚本 `backend/scripts/backup.py`：SQLite 在线备份 + uploads 打包为单个 tar.gz，支持容器内执行（备份写入 `./backend/backups/`），README 新增"备份与恢复"章节。

### 后端稳定性

- SQLite 默认开启 WAL 与 5 秒 busy_timeout，并发写不再轻易报 `database is locked`。
- 上传/封面的编码检测、全文正则切分、写盘等重型操作移出事件循环（线程池执行），大文件上传不再阻塞其他请求。
- 修复编码检测捕获错误异常类型的问题：含 NUL 的非 UTF-16 文件现在能正确回落 GBK，并新增 GB18030 兜底。
- 重新解析章节后，越界的阅读进度会自动钳制到新章节范围内。
- 目录规则测试与创建接口增加输入规模限制（文本 20 万字符、正则 500 字符），缓解恶意正则卡死风险。

### 阅读体验

- 修复快速连续切章时旧请求覆盖新章节的竞态；离开阅读页后未完成的请求不再写状态。
- 滚动性能优化：进度测量与界面更新合并到每帧一次，localStorage 改为停止滚动 300ms 后写入，并移除了 sessionStorage 重复写入。
- 修复阅读设置与全局主题/服务端偏好之间的同步漏洞，外部修改不会再被本地旧值覆盖。
- "全文"单章节（正则零匹配降级）的大书不再一次性渲染全部段落：初始渲染一批，滚动接近底部自动追加；普通章节渲染行为完全不变。
- 成功/信息类通知约 3 秒后自动消失，不再强制点"确定"；失败与确认操作仍需手动确认。
- Service Worker 发现新版本时不再立即刷新阅读页，离开阅读页后才完成刷新。
- API 请求默认 30 秒超时并给出明确提示；登录态失效（401）时统一清理会话并跳转登录页。

### 构建与部署

- 前端依赖纳入 `package-lock.json` 锁定，Docker 构建改用 `npm ci`，基础镜像升级到 Node 22 Alpine，构建可复现。
- 页面路由按需分包，首屏 JS 从约 373KB 降至约 206KB。
- Nginx 改为通过 Compose 服务名访问后端，并为文本/JSON/静态资源开启 gzip。
- Compose 为后端新增健康检查，前端等后端健康后再启动；两个服务日志限制为 10MB × 3 个文件滚动。
- 新增 GitHub Actions CI：后端 pytest、前端 typecheck/单测/构建在 push 与 PR 时自动运行。
- `docs/IMPLEMENTATION_STEPS.md` 与 `development-process.md` 标记为历史归档文档，避免其中过时表述（如 CORS）误导后续维护。

### 测试与验证

- 后端测试从 77 个增加到 100 个；前端引入 Vitest，新增 36 个单元测试（进度守卫、通知、API 客户端、分批渲染等纯逻辑）。
- `npm run typecheck`、`npm run test`、`npm run build`：通过。
- `docker compose up -d --build`：通过，backend 健康检查正常，`/health` 返回 `200`，gzip 生效。
- 备份功能经真实数据验证：恢复后的数据库逐表行数一致、uploads 文件全部一致；容器重启后书籍与进度不丢失。

## v1.14 — 2026-07-20

本版对整个前端进行“沉浸阅读风”UI/交互重设计（参考微信读书 / Apple Books），并修复章节目录虚拟滚动的文字抖动问题。后端 API、数据库结构、章节加载方式和阅读进度字段语义均未改变。

### 全站视觉重设计

- 配色从天空蓝/樱花粉更换为低饱和暖色系：浅色为暖纸白底 + 墨色文字 + 陶棕主色，深色为暖灰黑底 + 暖檀主色。
- 设计 token 仍集中在 `styles/index.css`，token 名称不变，组件层通过变量整体换肤；暗色继续由 `body.app-theme--dark` 驱动。
- 登录页改为居中双栏纯排版 + 暖白软面板；应用顶栏瘦身，导航改为下划线文字链接。
- 书架页改为横向书籍卡片与下划线分组筛选；详情页 Hero 纯排版、信息卡统一细边框分区。
- 规则管理页三处桌面表格/移动卡片双模板合并为单一响应式卡片列表。
- 阅读页仅做视觉更新：正文去卡片边框、窄栏纯排版，左侧工具栏改为纤细图标栏，右侧浮窗精简为进度条 + 上下章。**滚动模型、进度同步链路、定位几何零改动**。
- 主题切换从导航栏拆出，改为用户菜单旁的独立图标按钮（日/月图标）。

### 章节目录抖动修复

- 修复目录虚拟滚动估算步长（82px）与实际条目渲染高度（约 90px）不一致导致的内容反复校正、文字跳动。
- 目录条目改为固定 72px 高度（长标题单行省略），与列表间距之和严格等于估算步长。
- 在 `CATALOG_ITEM_ESTIMATED_HEIGHT` 旁补充注释：修改目录条目样式必须同步该常量。

### 共享层与死代码

- 新增共享组件 `BookCover`、`ProgressBar`、`PageHeader`，扩展 `PageStatusPanel` 为空/错误/加载三态。
- 新增 composables：`useContinueReading`（继续阅读跳转）、`useAsyncAction`（CRUD 操作模板）。
- 移除无使用方的 `PagePlaceholder`、`ui/tabs`、`ui/separator`、`ui/card` 及 `index.css` 中失效的暗色覆盖。
- 手写 resize 监听统一改用 `@vueuse/core` 的 `useMediaQuery`；`tailwind.config.js` 的圆角、颜色 fallback 与全局 token 对齐，`darkMode` 指向 `body.app-theme--dark`。
- PWA 主题色同步更新：`index.html`、`vite.config.ts`、`app-theme.ts`、全局兜底背景及用户主题色默认值（陶棕）。

### 验证与部署

- `npm run typecheck`：通过。
- `npm run build`：通过，PWA 产物正常生成。
- `node frontend/scripts/verify-ui-fixes.mjs` 与 `verify-reader-page-layout.mjs`：通过；回归中暴露的书架工具区单行约束、移动端阅读页顶部进度块隐藏两项行为已按原约束补齐。
- `docker compose up -d --build`：通过，同源入口与 `/health` 返回 `200`。
- Docker 数据卷未改动，书籍、规则与阅读进度数据保持不变。

## v1.13 — 2026-07-18

本版修复目录规则页面新增、编辑自定义规则时不显示保存按钮的问题，并完善小屏弹窗布局与保存完成后的状态收尾。后端 API、数据库结构、目录解析逻辑和字段语义均未改变。

### 目录规则弹窗

- 修复“取消”和“保存规则”被放入 `DialogContent` 未实现的 `footer` 命名插槽，导致按钮 DOM 没有渲染的问题。
- 将操作区改为弹窗默认内容，新增规则和编辑规则继续复用同一套表单及保存入口。
- 弹窗最大高度限制在当前视口内，表单主体内容过长时独立滚动，底部操作区保持可见。
- 弹窗宽度增加视口边距约束，改善移动端和较窄窗口下的显示。
- 为表单内操作按钮明确设置 `type="button"`，避免未来改用原生表单后触发意外提交。

### 保存流程

- 新增统一的弹窗重置与关闭逻辑，成功创建或更新规则后清理编辑状态并刷新规则列表。
- 修复保存请求进行中因 `submitting` 关闭保护而阻止成功回调关闭弹窗的问题。
- 保存期间继续禁用取消和保存按钮，避免重复请求或中途丢失提交状态。

### 验证与部署

- `npm run build`：通过，包含 TypeScript 检查、Vite 生产构建以及 PWA 产物生成。
- `docker compose up -d --build frontend`：通过，前后端容器已重新创建并正常运行。
- 同源入口 `http://localhost:7234/` 返回 `200`，`/health` 返回正常状态。
- 已确认部署后的前端资源包含新版“保存规则”操作。
- Docker 数据卷未删除，现有书籍、目录规则和阅读进度数据保持不变。

## v1.12 — 2026-07-16

本版继续收尾个人自托管体验，修复阅读页目录的双滚动问题，并精简登录页中已经失效或过于技术化的说明。后端 API、数据库结构和阅读进度字段语义均未改变。

### 阅读页目录

- 修复目录抽屉同时出现外层滚动条和章节列表滚动条的问题。
- 目录标题、阅读进度和快速跳转固定显示，仅章节列表作为滚动区域。
- 目录抽屉改用确定的弹性布局，不再通过 `100dvh - 固定像素` 估算列表高度。
- 设置抽屉继续保留整体滚动，两种抽屉使用独立的滚动策略。

### 登录页

- 左侧标题调整为“把喜欢的故事，留在自己的书架里。”并优化断句、字重和字距。
- 移除 API 地址、Token、错误透传等不适合作为功能卖点的技术描述。
- 功能说明收敛为项目真实具备的 TXT 私人书架、章节目录和阅读进度。
- 简化登录表单提示，避免“业务操作”等偏后台系统的措辞。

### 防回归与部署

- 扩展 `frontend/scripts/verify-reader-page-layout.mjs`，检查目录外层禁止滚动、章节列表独立滚动以及固定高度估算不得重新引入。
- Docker 前端入口保持 `7234`，后端继续只在 Compose 网络内开放 `8000`。
- 已重新构建镜像并通过同源入口完成页面、登录路由、健康检查和鉴权接口验证。

### 验证

- `npm run typecheck`：通过。
- `npm run build`：通过，PWA Manifest、Service Worker 和 Workbox 产物正常生成。
- 两个前端静态回归脚本：通过。
- Chromium 实测 `1223 × 749` 视口、424 章目录：外层面板不可滚动，章节列表为唯一滚动区域。
- 登录页 Chromium 实测：新版文案与三项真实功能正常显示，页面无横向溢出。
- `docker compose up -d --build`：通过，部署后的 `/health` 返回 `200`。

## v1.11 — 2026-07-16

本版面向固定自托管的个人使用场景，将浏览器访问方式收敛为完全同源。前后端仍通过 REST API 解耦，但部署时只保留一个对外入口。

### 架构调整

- 删除运行时本地 / 远程后端切换、后端地址校验和后端状态提示。
- 删除 `BackendSwitchModal.vue` 与 `frontend/src/utils/backend.ts`。
- API、封面和健康检查统一使用 `/api`、`/media/covers`、`/health` 相对路径。
- 本地开发继续使用 Vite proxy，Docker 部署继续使用 Nginx proxy。
- 后端移除标准 `CORSMiddleware`、`ReflectCORSMiddleware` 与 `CORS_ORIGINS` 配置。
- Docker 不再向宿主机发布后端端口，只通过 Compose 网络向前端 Nginx 暴露 `8000`。
- 前端端口可通过 `FRONTEND_PORT` 修改，默认 `7234`。

### 登录兼容

- Token 恢复为单一固定存储键，不再按后端地址隔离。
- 升级时自动迁移当前 Origin 对应的旧同源 Token。
- 自动清理废弃的后端选择配置与切换提示，不会迁移其他远程后端的 Token。

### 影响

- 不修改后端业务接口、SQLite 表结构、章节加载方式和阅读进度语义。
- 浏览器不再支持从一个前端页面连接另一台后端。
- 域名或隧道部署必须把 `/api/`、`/media/covers/`、`/health` 与前端页面保持在同一个 Origin。
- curl 和服务端程序仍可直接访问 FastAPI；浏览器跨域直连不再受支持。

### 验证

- `npm run typecheck` 与 `npm run build`：通过，PWA 产物正常生成。
- 两个前端静态回归脚本：通过。
- `pytest -q`：`77 passed`；另有 1 条来自 FastAPI TestClient 依赖的弃用警告。
- `docker compose config` 与 `docker compose up -d --build`：通过。
- 容器实测：页面、登录路由和 `/health` 返回 `200`；`/api/books` 经同源代理返回预期 `401`；后端无宿主机端口映射。

## v1.10 — 2026-07-16

本版聚焦目录规则应用的可预期性、全站反馈一致性和移动端目录体验。后端 API、数据库结构以及阅读进度字段语义均未改变。

### 新增

- 书籍详情页新增“应用后预览”：
  - 选择目录规则后，使用现有 `POST /api/chapter-rules/test` 对当前书籍进行预检。
  - 展示预计章节总数和前 10 个章节标题。
  - `FULL_TEXT` 规则直接显示单章节“全文”。
  - 零匹配时明确提示实际应用将降级为“全文”单章节。
  - 使用请求序号忽略过期响应，快速切换规则时不会被旧结果覆盖。
- 新增全局 `AppNotificationDialog` 和通知队列：
  - 统一成功、错误、提示、警告及确认交互。
  - 删除书籍、分组和自定义规则不再调用浏览器原生 `confirm()`。
  - 危险操作支持独立标题、按钮文案和破坏性样式。

### 改进

- 移除 `vue-sonner`，应用反馈统一使用 Reka Dialog 与现有主题变量，明暗主题和移动端样式保持一致。
- 阅读页目录增加章节滑块快速跳转；长目录继续使用虚拟列表，打开目录时定位当前章节。
- 阅读页与书籍详情目录加宽滚动条，触屏设备更容易拖动。
- 移动端应用顶栏改为品牌、账号、导航的网格布局，隐藏冗长后端摘要。
- PWA Manifest 的 `display` 从 `fullscreen` 调整为 `standalone`，隐藏浏览器地址栏但保留系统状态区域。
- 远程后端配置增加 Mixed Content 预校验；HTTPS 页面会拒绝 HTTP 后端地址。
- HTTPS 请求失败时提供更明确的地址、服务和 SSL/TLS 排查提示。
- Docker 默认宿主机端口统一为前端 `7234`、后端 `8234`，Compose 默认固定 `DEBUG=false`。

### 行为说明

- 规则预览只读取测试结果，不会修改书籍目录；只有点击“重新解析目录”才会写入章节数据。
- 规则测试接口最多返回前 20 个匹配项，所以详情页最多展示其中前 10 个标题，但总章节数使用完整匹配计数。
- 本版不包含手势返回书架功能；相关试验改动已经回滚。

### 升级提示

- 前端依赖有变化，更新后需要重新构建镜像或重新执行 `npm install`。
- PWA 用户若仍加载旧资源，请先强制刷新；必要时注销旧 Service Worker 后重新打开。
- 当前 Compose 端口和 `DEBUG` 为固定值，修改根 `.env` 中同名端口或 `DEBUG` 不会覆盖它们；详情见 README。

### 验证

- `npm run typecheck`：通过。
- `npm run build`：通过，PWA Manifest、Service Worker 和 Workbox 产物正常生成。
- `node frontend/scripts/verify-ui-fixes.mjs`：通过。
- `node frontend/scripts/verify-reader-page-layout.mjs`：通过。
- `docker compose config`：通过。
- `pytest -q`：`72 passed, 2 failed`。失败项均位于 `backend/tests/test_deployment_config.py`，仍断言旧端口 `7000/21412`；当前实际配置为 `8234/7234`，测试需要后续同步。

## v1.09 — 2026-04-24

- 后端新增原生 ASGI `ReflectCORSMiddleware`，优先处理 OPTIONS 并反射请求 Origin，修复域名、反向代理和隧道访问中的跨域失败。
- 新增 `POST /api/auth/change-password`；验证旧密码后更新密码，成功后前端退出当前会话。
- 修复暗色主题下弹窗、抽屉、下拉层和输入区的背景透明度及硬编码颜色。
- 优化移动端用户菜单、书架卡片密度和详情页返回操作。
- 移除书架卡片右上角“开始/继续阅读”标签。

## v1.08 — 2026-04-22

- 日间主题调整为天空蓝与樱花粉配色，页面和基础组件统一使用主题变量。
- 引入 `vite-plugin-pwa`，生成 Manifest、Service Worker 和应用图标，支持安装到桌面。
- 增加安全区域适配，改善刘海屏和底部手势区域显示。
- 此版本最初使用 `fullscreen`；已在 v1.10 改为 `standalone`。

## v1.07 — 2026-04-22

- 完成 Shadcn 风格基础组件的暗色模式适配。
- 修复 `Input` 缺失 `v-model` 导致表单无法输入的问题。
- 阅读页新增返回书架入口并精简同步状态展示。
- 修复 Dialog、Select 等浮层在暗色主题下过度透明的问题。

## v1.06 — 2026-04-22

- 前端从 Naive UI 迁移到 Shadcn Vue 风格组件、Reka UI 与 Tailwind CSS。
- 替换按钮、输入框、选择器、对话框、抽屉、表格、滑块、上传和进度条等组件。
- 移除 `naive-ui`，补充 `components.json`、Tailwind/PostCSS 配置和 [frontend/MIGRATION.md](./frontend/MIGRATION.md)。
- 此版本引入的 `vue-sonner` 通知已在 v1.10 被应用内对话框替代。

## v1.05 — 2026-03-17

- 收口书架页顶部工具区的响应式排列。
- 手机端隐藏阅读页顶部进度块，但保留进度计算和同步。
- 正文按换行生成真实段落，修复段间距和首行缩进。
- 增加手机端阅读宽度映射，使宽度设置在窄屏生效。

## v1.04 — 2026-03-17

- 新增本地 / 远程后端切换，API 请求在运行时解析当前后端。
- Token 按后端维度隔离，切换后端时清除当前会话并重新登录。
- 增加后端地址校验和当前后端摘要。
- 重整书架工具栏、规则管理页首屏和移动端规则卡片布局。
- 收口全站 surface、border、shadow、radius、spacing 等主题 token。

## v1.03 — 2026-03-16

- `users` 表增加 `preferences_json`，新增 `GET/PATCH /api/preferences`。
- 账号级同步书架排序、搜索、当前分组和阅读设置。
- 阅读设置包含字号、行高、字间距、段间距、阅读宽度与主题。
- 兼容导入旧浏览器 `localStorage` 偏好，并归一化非法或缺失字段。

## v1.02 — 2026-03-16

- 修复编辑书名只改到简介字段的问题。
- 统一 `title` 为展示书名、`description` 为简介、`file_name` 为原始上传文件名。
- 书架、详情和阅读页在元数据更新后显示一致的书名。

## v1.01 — 2026-03-16

- 书籍详情页不再直接展开完整目录，改为“查看目录”按钮与桌面弹窗 / 移动抽屉。
- 章节可从目录直接跳转到阅读页，长目录不再拉长详情页。
- FastAPI 文档端点与 `DEBUG` 绑定：调试模式开放 `/docs`、`/redoc`、`/openapi.json`，非调试模式关闭。
