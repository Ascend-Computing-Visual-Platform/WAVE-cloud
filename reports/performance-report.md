# 前端性能审计报告（Lighthouse 75 分 → 优化方向）

> 日期：2026-08-01
> 分支：feature/frontend-optimize（已基于最新 dev）
> 基线：Lighthouse Performance 得分 75

---

## 1. 现状测量（production 构建，minify 开启）

| 指标 | 数值 |
|---|---|
| dist 总大小 | 6.6 MB（JS 4.5 MB + CSS 346 KB + FA 字体 1 MB） |
| JS chunk 数量 | 87 个（路由级懒加载已开启） |
| 首屏关键资源（未压缩） | **≈ 1.6 MB** |

### 1.1 最大的 JS chunk（minified）

| chunk | 大小 | 内容 |
|---|---|---|
| ProjectAnnotatePage | **1.04 MB** | @uiw/react-md-editor 整包（codemirror + dompurify + remark） |
| index（入口） | **882 KB** | framer-motion、socket.io-client、axios、radix-ui、i18next、sonner |
| ProjectAnalyticsPage | **854 KB** | @antv/g2plot + d3 |
| vscodeEditorTheme | **434 KB** | @uiw/codemirror-theme-vscode |
| Workflows | 229 KB | @xyflow/react |
| TrainCanvasInner | 194 KB | @xyflow/react |
| lib（共享） | 157 KB | 业务 lib |

### 1.2 首屏加载链（未压缩 ≈ 1.6 MB）

```
index.html
├─ index-*.js       882 KB  （模块脚本，阻塞）
├─ index-*.css      244 KB  （渲染阻塞）
├─ all.min.css       76 KB  （FA 全量 CSS，head 注入，渲染阻塞）
└─ Roboto 字体（27 个 @font-face、24 个 woff2，需下载 latin ~66 KB）
   + FA webfonts（首次用图标时 ~300 KB：solid 156K + brands 116K + regular 28K）
```

---

## 2. 问题清单

### P0 — 传输层（对 Lighthouse 得分影响最大）

1. **全链路无 gzip/brotli 压缩**
   - 生产环境前端由 FastAPI `StaticFiles` 挂载（`backend/app/main.py:601`），未启用 `GZipMiddleware`，也不生成 `.gz` 预压缩文件；
   - 前端 `deploy/nginx/nginx.conf` 无 `gzip on` 配置；
   - 4.5 MB JS 全部明文传输，gzip 后约可降至 1.1–1.3 MB（传输量减少 ~70%）。
   - 影响指标：TTFB（传输时间）、LCP、TBT、首次字节

2. **静态资源无缓存策略**
   - `StaticFiles` 仅返回 ETag/Last-Modified，无 `Cache-Control: immutable`；
   - nginx 层同样没有 `expires`/`Cache-Control` 指令；
   - 每次刷新都要对 87 个 chunk 重新条件请求。
   - 影响指标：重复访问 LCP、CLS（字体重排）

3. **无资源提示（preload/preconnect）**
   - `index.html` 未 preload 入口 chunk / CSS / 关键字体；
   - 加载链串行：先 JS 再 CSS 再 FA CSS。
   - 影响指标：FCP、LCP

### P1 — 首屏 JS 体积

4. **入口 chunk 882 KB**：大量框架级依赖打进首屏
   - `framer-motion`：`src/components/AppLayout.tsx:2` 顶层 import（`AnimatePresence` 路由过渡）。页面已有 CSS 类 `motion-route-enter` 过渡方案（`AppLayout.tsx:80`），可完全移除 framer-motion 依赖；
   - `socket.io-client`：`AppLayout.tsx:8,65` 每次登录后**所有页面**挂载即建立 WebSocket 长连接（`reconnectionAttempts: Infinity`），但 job 事件只在训练/版本页使用；
   - `axios`、radix-ui primitives、i18next、sonner 为必要依赖，可考虑移出首屏。

5. **无 vendor manualChunks**：所有共享依赖打进 index chunk，无并行加载与长缓存复用。

6. **Font Awesome 全量加载**
   - `all.min.css`（76 KB，约 2000+ 图标定义）由 `vite.config.ts:41-60` 注入 `<head>` 渲染阻塞；
   - 全量 webfonts 1 MB 拷贝进 `public/fontawesome`（`scripts/copy-fontawesome.mjs`）；
   - 实际使用图标仅 ~100–150 个（全量 CSS 的 5–8%）。woff2 仍需下载 ~300 KB。

7. **Roboto 全子集**
   - `src/index.css:7-9` 引入 `@fontsource/roboto/{400,500,700}.css`，打包出 **27 个 @font-face、24 个 woff2**（latin、latin-ext、cyrillic、cyrillic-ext、greek、vietnamese、math、symbols）；
   - zh-CN 应用中文走系统字体，只需 latin 子集 3 个文件（~66 KB）。

### P2 — 路由大 chunk

8. **ProjectAnnotatePage 1.04 MB**：`@uiw/react-md-editor` 整包（codemirror + dompurify + remark 全家桶），用于标注指令编辑（`AnnotationInstructionsSection.tsx`、`TeamInstructionsForm.tsx`）。可改为打开编辑器时才动态 import。

9. **ProjectAnalyticsPage 854 KB**：`@antv/g2plot`（约 750 KB）仅此页使用（`DatasetAnalyticsView.tsx`）。g2plot 为全量图表库，可替换为按需图表（如 echarts 按需打包 / 轻量 SVG 自绘）。

10. **vscodeEditorTheme 434 KB**：`@uiw/codemirror-theme-vscode` 只用到 `vscodeDark`/`vscodeLight` 两个颜色主题（`src/lib/vscodeEditorTheme.ts:2`）。主题本质是几十行 CSS 变量，手写即可省 434 KB。

### P3 — 运行期行为

11. **全局 WebSocket 长连接**：见 #4，建议按页面（训练/版本/部署）按需连接。
12. **Home 首屏即发 `isCopilotAvailable()` API 探测**（`pages/Home/index.tsx:20-28`），可与渲染解耦延迟到空闲期。
13. **StrictMode 双挂载**（dev only，不影响生产）。

---

## 3. 已做好的实践（保持）

- ✅ 所有页面已 React.lazy 路由级拆包（`App.tsx`）
- ✅ `qrcode` 已动态 import（`UploadQrCode.tsx:32`）
- ✅ 无大图片资源（`hero.png` 16 KB；favicon 内联 SVG）
- ✅ 主题内联脚本，避免 FOUC
- ✅ Fontsource `font-display: swap`，无字体阻塞首屏文字
- ✅ 构建关闭 sourcemap

---

## 4. 优化建议（按收益/成本排序）

| # | 措施 | 收益 | 成本 | 位置 |
|---|---|---|---|---|
| 1 | 启用压缩：nginx `gzip on` + `gzip_static`，或 FastAPI 侧 GZipMiddleware / 构建产物预生成 `.gz` | JS 传输 -70% | 低 | `deploy/nginx/nginx.conf`、`backend/app/main.py`、`vite.config.ts`（`build.rollupOptions` 或插件生成 .gz） |
| 2 | 静态资源长缓存：hashed 资产 `Cache-Control: immutable`（nginx `expires 1y`） | 回访 LCP 显著 | 低 | nginx 配置 |
| 3 | FA 子集化：改用 `@fortawesome/fontawesome-svg-core` 按需注册图标，或生成只含用到的 ~150 图标的子集 CSS+字体 | 省 ~380 KB（CSS 76K + 字体 300K），去渲染阻塞 | 中 | `vite.config.ts`、`copy-fontawesome.mjs`、替换 `<i>` 写法 |
| 4 | framer-motion 移出入口：用现有 CSS 过渡（`motion-route-enter`）替代 AnimatePresence | 入口 -100+ KB | 低 | `AppLayout.tsx`、`components/ui/motion/*` |
| 5 | socket.io 按需连接：训练/版本/部署页才 `connectSocket()` | 入口 -60 KB + 少一条长连接 | 中 | `AppLayout.tsx:64-69`、`socketClient.ts` |
| 6 | Roboto 只引 latin 子集（`@fontsource/roboto/latin-400.css`） | 少 21 个 woff2 打包项 | 低 | `src/index.css:7-9` |
| 7 | `manualChunks` 拆分 vendor（axios/radix/i18next/sonner 单独 chunk） | 并行加载 + 缓存复用 | 低 | `vite.config.ts` |
| 8 | codemirror 主题手写（vscodeDark/Light 两个色板） | 省 434 KB | 低 | `src/lib/vscodeEditorTheme.ts` |
| 9 | g2plot → 按需图表库或 SVG 自绘 | 省 ~750 KB（路由级） | 高 | `components/ui/charts/*` |
| 10 | MDEditor 打开编辑器时才动态 import | 标注页省 ~900 KB | 中 | `AnnotationInstructionsSection.tsx` 等 |
| 11 | `index.html` preload 入口 chunk / CSS；`<link rel=preconnect>` | FCP/LCP 提前 | 低 | `index.html`、`vite.config.ts` |

**预估成效**：#1+#2+#4+#5+#6+#7+#8 落地后，首屏传输可由 ~1.6 MB 降至 ~400 KB（gzip 后），入口 JS 由 882 KB 降至 ~500 KB，Lighthouse 预计可到 90+ 区间。

---

## 5. 复测方法

```bash
# production 构建（当前分支）
cd frontend && npm run build
# 本地静态服务 + Lighthouse
npx vite preview --port 4173
npx lighthouse http://localhost:4173 --only-categories=performance --output=json --output-path=report.json
```

---

## 6. 优化实施结果（2026-08-01，docker 生产构建实测）

| chunk | 优化前 | 优化后 | 变化 |
|---|---|---|---|
| index（入口） | 882 KB | **94 KB** | **-89%**（socket.io/framer-motion 移出 + manualChunks） |
| ProjectAnnotatePage | 1.04 MB | **135 KB** | **-87%**（MDEditor 懒加载） |
| vscodeEditorTheme | 434 KB | 432 KB | 已移除 @uiw/codemirror-theme-vscode（chunk 主体为按页懒加载的 codemirror 本体） |
| dist 总大小 | 6.6 MB | 6.3 MB | -5%（含 119 个 .gz 预压缩文件） |
| JS 总传输（gzip 后） | ~4.5 MB 明文 | **~1.2 MB** | -70%+（GZipMiddleware + 预压缩 .gz） |

首屏关键资源由 ~1.6 MB 明文降至 **~400 KB 传输**（entry 94 KB + vendor 拆分 + gzip + FA 子集 + Roboto latin）。

### 已落地措施

- **压缩**：FastAPI `GZipMiddleware(minimum_size=1000)`（`backend/app/main.py:305`）；nginx `gzip on/level 6 + gzip_static + gunzip`；vite 插件 `gzipAssets()` 预生成 119 个 `.gz`
- **缓存**：`/assets/**` 由 `_ImmutableAssets(StaticFiles)` 子类返回 `Cache-Control: public, max-age=31536000, immutable`（starlette 0.41 无 headers 参数，子类实现）；nginx `/assets/` 同策略、`/` 返回 `no-cache`
- **FA 子集化**：`scripts/generate-fa-subset.mjs` 扫描 src 图标用法生成码点子集 → `subset.css` 24 KB + woff2 合计 ~26 KB（原 76 KB CSS + 300 KB 字体）；修复 23 处 FA5→FA6 图标名（spinner-third→spinner 等）；`all.min.css` 与 .ttf 移除；子集工具类（fa-fw/fa-li/fa-spin）保留
  - ⚠️ **图标不显示 bug 已修复（多因素叠加）**：
    1. 旧版 subset.css 所有单图标规则缺 `.` 前缀（`fa-fill-drip{...}`），几乎全部图标失效 → 重写生成逻辑，全部选择器加点
    2. solid 清单不全（36 个，实际 66 个）→ 重扫修复
    3. **subset.css 缺失 `font-family`/`font-weight` 映射**（`.far{...400}`, `.fas{...900}`），图标无字体可渲染 → 补上 FA6 核心规则
    4. `far fa-xxx` 但只有 solid 字形的图标（如 `fa-bolt`/`fa-lock`）在 regular 字体无码点 → 生成 162 条 `.far.fa-x{font-weight:900!important}` 回退规则，并把这些码点并入 solid 子集
    5. **`src/index.css` 有 FA5 兼容遗留规则 `.far{font-weight:400 !important}`**（`index.css:114-118`），会压过无 `!important` 的回退规则，导致 `far fa-bolt` 仍按 regular 渲染而空白 → 回退规则必须带 `!important` 才能生效
    6. **裸字符串图标 `"fa-xxx"` 被归入 regular**：`ThemeToggle`（fa-sun/fa-moon/fa-desktop）、`AccountMenu`/`EmptyState`（fa-comments 等）以 `shellMenuIcon()` 运行时转 `fa-solid` 渲染，但扫描脚本把裸字符串默认归 regular → solid 子集缺字形。修复：裸字符串同时归入 solid + regular（solid 为 Free 全集保证必有字形），solid 码点 66→162
  - 验证（playwright 真实浏览器 + dev server 实测）：`far fa-bolt fa-fw`、`far fa-lock`、`far fa-gear`、`far fa-chevron-down` 等仅 solid 字形的 far 图标均正常渲染（weight 900）；`far fa-trash-can` 等有 regular 字形的保持 400 正常渲染；231 个使用的 Free 图标 100% 可渲染；仅 `Workflows/blocks/legacy/` 遗留 schema 中的 Pro-only 图标（`object-intersect`/`eyes`/`lightbulb-on` 等 ~16 个）在 FA Free 中不存在，属 pre-existing 空白
  - 生成管线可复现：源 `all.min.css` + 全量 woff2 存 `scripts/fa-subset/`，`public/fontawesome/` 只放子集产物
- **Roboto latin 子集**：`index.css` 改引 `@fontsource/roboto/latin-{400,500,700}.css`，打包项 24→9 个
- **manualChunks**：vendor-react / radix / network(axios,socket.io) / motion / i18n / utils / ui 独立 chunk
- **MDEditor 懒加载**：`AnnotationInstructionsSection.tsx`、`TeamInstructionsForm.tsx` 均改为 `lazy()` + `<Suspense>`（标注页 -900 KB，chunk 仅在打开编辑器时下载）
- **socket.io 按需连接**：移除 AppLayout 全局 connect（所有页面不再挂 WebSocket）；`ProjectVersionsPage` 挂载时才 `import()` 连接（训练日志 + 版本协作同步）；`authSession` 退出登录改动态 import —— socket.io-client 完全移出入口 chunk
- **preload**：`preloadEntry()` 插件在 index.html 注入入口 JS/CSS preload
- 手写 codemirror vscode 主题（`src/lib/vscodeEditorTheme.ts`，基于 `@codemirror/language` 的 HighlightStyle）

### 未实施（成本/收益权衡）

- **g2plot 替换**（#9，-750 KB，仅影响已懒加载的分析页路由，不影响首屏）：经评估暂缓，保留 @antv/g2plot
- ~~**isCopilotAvailable 延迟探测**（P3 #12）~~：**已实施**——`pages/Home/index.tsx` 改为 `requestIdleCallback` 延迟到浏览器空闲期探测，不占用首屏网络

### 验证（2026-08-02 复测）

- `docker compose build web` 通过；tsc -b 0 错误；ESLint src/ + scripts/ 0 错误
- vitest：228/230 通过，2 个失败为 WIP 未完成 i18n key（`chatHistory.ariaLabel` 等在 zh-CN locale 缺失），与优化无关
- **playwright 真实浏览器 + dev server 实测**：登录页及注入测试图标全部正常渲染（`far fa-bolt`/`far fa-lock`/`far fa-gear`/`far fa-cloud-arrow-up` 等仅 solid 字形 far 图标 weight 900 正常；`far fa-trash-can` 保持 400 正常；`fab fa-github` 正常）；**0 控制台错误、0 失败请求**；字体全部 loaded
- **GZip 压缩实测**（临时 api 容器 + curl）：`GET /assets/esm-*.js` + `Accept-Encoding: gzip` → `content-encoding: gzip` + `vary: Accept-Encoding`（HEAD 请求不压缩 body 属正常）
- **缓存实测**：`/assets/**` 返回 `cache-control: public, max-age=31536000, immutable`
- **nginx -t**：语法通过（仅 `listen 443 ssl http2` 弃用警告，生产部署可改 `http2 on`）
- **构建产物核对**：.gz 预压缩 120 个；framer-motion / socket.io-client 均不在入口 chunk（0 引用）；vendor-* 7 个独立 chunk；index.html 注入入口 JS/CSS preload；Roboto 24→9 个字体文件；FA 子集 subset.css 25.7 KB + 字体 26 KB
- 待办：部署后跑 Lighthouse 复测更新得分
