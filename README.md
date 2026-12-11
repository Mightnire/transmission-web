# Transmission Web · Office 2016 Fluent Ribbon

[![Vue 3](https://img.shields.io/badge/Vue-3.4-42b883.svg)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF.svg)](https://vitejs.dev/)
[![Transmission RPC](https://img.shields.io/badge/Transmission-RPC%2016%20(3.x%20%2F%204.x)-1b5e20.svg)](https://github.com/transmission/transmission/blob/main/docs/rpc-spec.md)
[![Offline](https://img.shields.io/badge/offline-100%25-0078d4.svg)](#-功能亮点)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A lightweight, dependency-free **Transmission Web UI** for routers and low-spec embedded devices.
The interface follows **Microsoft Office 2016 Ribbon** conventions (flat solid colors, tabbed command groups, contextual tab) while keeping the final bundle small enough for router flash storage.

一款为路由器（Padavan / OpenWrt）与低配设备打造的轻量 **Transmission Web 客户端**。
界面采用 **Microsoft Office 2016 Ribbon** 设计语言：纯平色块、选项卡式功能分组、选中任务时出现上下文选项卡，同时保持极小的构建体积与完全离线自治。

> 本项目后续可能会考虑使用 Vanilla JS 进行重写……
>
> 当前使用的 Vue 对于低版本浏览器兼容不好……

> [!IMPORTANT]
> **📢 重要使用须知与部署约定 (Deployment Notice)**：
> **本项目不支持在前端 Web 界面中手动输入或动态配置外部 Transmission RPC 的 URL 地址与登录凭据。**
> 
> 本 Web UI 专门设计为**直接作为 Web 静态资源包挂载/部署在 Transmission 宿主机环境（如路由器 Padavan/OpenWrt、NAS、Docker 容器）**同源运行；在本地开发与调试阶段，则由 Vite 服务端通过环境变量（`TRANSMISSION_HOST` / `TRANSMISSION_PORT` / `TRANSMISSION_USER` / `TRANSMISSION_PASS`）统一反向代理与注入凭据，不需要也不支持用户在页面运行时随意手动更换远端服务器地址。
> 
> *Notice: This project does NOT support configuring custom RPC URLs or credentials from within the web interface. It is designed to be hosted directly on the same origin as the Transmission daemon (e.g. router flash, NAS, or Docker container), or proxied via Vite dev environment variables.*

---

## ✨ 功能亮点

- **Office 2016 Fluent Ribbon**
  - 顶层 `文件` 菜单 + `任务` / `传输与网络` / `维护工具` / `视图与首选项` 四个选项卡。
  - 选中种子后动态出现 `种子设置` 上下文选项卡（琥珀色顶栏标识），集中放置优先级、独立限速、做种停止规则、重命名/移动目录等属性。
  - 所有下拉菜单通过 `Teleport` 挂载到 `body`，不被 Ribbon 的 `overflow` 裁剪；支持点击空白处、按 `Esc` 关闭。
- **Office 2016 全屏「文件」菜单（Backstage）**
  - 点击 `文件` 不再是窄下拉菜单，而是打开 Office 2016 风格的全屏 Backstage：左侧深红导航，右侧信息面板。
  - `信息`：实时上下行速度、活动/完成任务数、实时速度曲线与快捷操作。
  - `统计`：类似 BiglyBT 的实时下载/上传速度面积图（最近 6 分钟），以及本次会话 / 历史累计统计和任务构成。
  - `关于`：Web UI / Transmission 核心 / RPC 版本、离线状态、MIT 协议与仓库入口。
- **批量标签（Batch Labels）**
  - 多选种子后一次性追加 / 覆盖 / 清空标签；相同标签集合自动合并为单次 `torrent-set`，结束后只刷新一次列表。
- **真正的即时反馈（Optimistic Update + Confirm）**
  - 暂停 / 开始 / 立即开始 / 校验 / 删除会在本地立即改变状态。
  - 新增「服务端确认保护层」：RPC 返回后若快照仍是旧状态，不会把刚点下的暂停冲回「正在做种」，消除数秒抖动。
- **可调节的详情面板**
  - 详情面板默认高度更宽裕，可拖拽顶部手柄自由调整；标题栏左侧箭头在「紧凑 / 展开」之间切换，右侧 X 才真正关闭。
  - 文件树目录行的大小与进度由子文件聚合得出，不再显示无意义的 `0 B / 0%`。
  - 文件树与种子列表同样铺满两端，使用 Windows Explorer 风格的层级引导线；独立的多选机制与“勾选=下载”解耦。
  - 文件/目录支持右键菜单：重命名、标记下载、高/普通/低优先级、复制名称。
  - 高/低优先级文件会同时改变左侧色条、优先级下拉框和文件名颜色。
  - 支持对**当前选中**的文件批量设置优先级（点击行选择，Ctrl 可多选）。
  - 详情页「扩展信息」展示元数据完成度、私有种子、传输停滞、文件数量、连接上限，以及创建/修改时间、未校验数据、空闲 ETA、Torrent 文件路径等诊断字段。
- **OneNote 风格单行 Ribbon**
  - 选项卡下方只保留一行命令，去掉了大按钮与分组标题，垂直空间更省。
  - 宽屏显示按钮文字；宽度不足时按断点逐级折叠为纯图标，`title` 提示保留。
- **可选紧凑密度**
  - 「视图与首选项 → 界面 → 紧凑密度」会压缩 Ribbon 高度与表格行高，保留全部 Fluent 功能，适合 1080p/小屏提高信息密度。
- **BiglyBT 风格区块映射**
  - 新增「区块映射」标签页：根据 `pieces` bitfield 绘制完成/缺失；Transmission 4.x 若返回 `availability`，额外绘制可用副本热力图。
  - 3.07 的 `availability` 为空时，可用性图例静默隐藏，只保留完成/缺失位图，不显示误导性的 0。
  - 悬停显示区块编号、完成状态、可用副本、区块大小与所属文件；底部附颜色图例。
- **更多 RPC 信息**
  - 统计页通过 `free-space` 显示下载目录可用空间（Transmission 4.x 还会显示总容量与使用进度条）。
  - 节点页按 Tracker / DHT / PEX / LPD / LTEP / 入站 / 缓存 / 打洞 展示 Peer 来源，并新增加密/入站方向列；服务端返回字节计数时再显示已下载/已上传。
  - 会话统计补充 `filesAdded` 与 `sessionCount`；种子表新增「元数据」「停滞」可选列。
  - Tracker 表新增上次/下次宣告时间；4.x 若返回 `sitename` / `downloaderCount` 会额外显示对应列。
  - Web Seed 以明细列表展示 URL 与活跃数量。
  - 统计页新增「网络诊断」：DHT/PEX/LPD/uTP、加密、端口、黑名单，并支持按需测试端口与更新黑名单。
  - 列表请求优先使用 `format: "table"`，并配合 `recently-active` 增量更新（3.07 均支持），周期性回退全量校准。
- **Tracker 状态与校验**
  - Tracker 结果在本地解析并着色：成功绿色、连接失败/访问拒绝红色、HTTP 429 等限流黄色、等待宣告灰色。
  - 支持 `Could not connect to tracker`、`Connection failed`、`access denied`、`HTTP 401/403/429/5xx` 等常见结果。
  - 显示每个 Tracker 的上次/下次宣告时间，悬停可查看完整本地时间。
  - 校验本地数据前增加 Fluent 确认框，避免误触暂停传输。
- **完整 Fluent 对话框，零原生弹窗**
  - 添加、属性、首选项、重命名、移动目录、删除确认、统计、关于、批量标签、Tracker 增删全部为应用内对话框。
  - 文件菜单内的「添加任务」「首选项」改为页面内嵌，不再从 Backstage 跳出独立窗口；工具栏入口的对话框仍然保留。
  - 支持 `Esc` 关闭、自动聚焦输入框、危险操作二次确认、成功/失败 Toast（不同图标与颜色）。
- **全量离线图标**
  - 80+ 个 Microsoft Fluent System Icons 24 Regular 矢量路径内联在 `FluentIcon.vue` 中，**0 外部字体、0 外部图标、0 CDN 请求**。
- **三语国际化**
  - 简体中文 / English / Русский，所有新增文案、Toast、单位与时间格式均同步维护；缺失键自动回退英文。
- **桌面与移动端**
  - 桌面端为可排序、可拖拽列宽、可自定义显示列与列顺序的表格，支持拖拽表头或列菜单上下移动；内置 30+ 个来自 Transmission RPC 的字段（已下载/上传、剩余、有效数据、添加/完成/活动时间、做种/下载时长、优先级、保存路径、标签、哈希、限速、错误信息等）。
  - 移动端/窄屏（≤1024px）自动切换为抽屉侧栏；侧栏始终显示文字与徽章，不再出现 48px 纯图标栏。
  - 移动端顶部「更多操作」面板收纳 Ribbon 常用命令；多选数量徽章靠右显示；自定义列会以附加指标显示在卡片中。
  - 移动端工具条新增「更多操作」底部面板，收纳 Ribbon 常用命令。
  - 支持浅色 / 深色主题、轮询频率调节、会话统计、Tracker / 标签侧栏分组。
- **轻量且无重型依赖**
  - 运行时仅依赖 Vue 3；无 UI 组件库、无图标库、无状态管理库。

---

## 🚀 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9

### 安装与本地联调

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
npm run dev
```

打开 `http://localhost:3000`。开发服务器会把 `/transmission` 反向代理到路由器，并自动注入 HTTP Basic Auth，避免浏览器 401 弹窗。

`.env.local` 可用变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `TRANSMISSION_HOST` | `192.168.2.1` | 路由器 Transmission RPC 主机 |
| `TRANSMISSION_PORT` | `9091` | RPC 端口 |
| `TRANSMISSION_USER` | `admin` | Basic Auth 用户名（留空则不注入） |
| `TRANSMISSION_PASS` | `admin` | Basic Auth 密码 |

> 也兼容 `VITE_ROUTER_HOST` / `VITE_ROUTER_PORT` / `VITE_ROUTER_USER` / `VITE_ROUTER_PASS` 旧变量名。

### 生产构建

```bash
npm run build
```

构建由 `vue-tsc && vite build` 驱动，产物输出到 `dist/`。当前约：

| 文件 | 原始 | gzip |
| --- | --- | --- |
| `index.html` | 2.5 kB | 1.2 kB |
| `assets/index-*.css` | 153 kB | 22.5 kB |
| `assets/index-*.js` | 517 kB | 149 kB |

`base: './'` 使产物可以部署在任意子路径（如 `/transmission/web/`）下。

---

## 📦 部署到路由器

将 `dist/` 内所有文件上传并替换 Transmission 的 Web 目录：

- **Padavan**：`/usr/share/transmission/web/`
- **OpenWrt**：`/usr/share/transmission/web/`

也可以把 `dist/` 同步到 `/tmp` 后 `mount --bind` 做无损热更新，无需重启 Transmission。

---

## 🧱 项目结构

```text
transmission-web-md1/
├── index.html                     # 入口，内联 favicon，无外部字体
├── vite.config.ts                 # 开发代理 / Basic Auth / 版本号注入
├── ARCHITECTURE.md                # 模块边界、RPC 可行性与重构路线
├── src/
│   ├── main.ts                    # 应用入口
│   ├── api/                       # RPC 传输与类型契约
│   ├── core/                      # 与 UI 无关的纯工具（格式化、列配置）
│   ├── components/
│   │   ├── common/                # FluentIcon / TransmissionLogo
│   │   ├── layout/                # AppBar / Drawer / TorrentList
│   │   ├── torrent/               # TorrentTable / TorrentCard / TorrentDetail / FileTree / PieceMap
│   │   ├── backstage/             # FileBackstage / SpeedChart
│   │   └── dialogs/               # Add / Session / Props / BatchTags / FluentActionDialogs
│   ├── stores/transmission.ts     # 兼容门面（后续拆为 modules/*）
│   ├── locales/                   # zh-CN / en-US / ru-RU
│   └── styles/                    # 设计令牌与 Ripple
```

> 更细的模块拆分计划、RPC 支持矩阵和 UI 演进方向见 [ARCHITECTURE.md](ARCHITECTURE.md)。

> 目录名与 `md1.css` 保留了项目早期的 Material Design 1 历史命名；当前视觉规范已统一为 Fluent / Office 2016。

---

## 🎨 设计令牌

| Token | Light | Dark | 用途 |
| --- | --- | --- | --- |
| `--ribbon-header-bg` | `#b71c1c` | `#222222` | Office 标题栏 / 选项卡背景 |
| `--ribbon-header-tab-active-bg` | `#ffffff` | `#2c2c2c` | 激活选项卡 |
| `--ribbon-contextual-border` | `#ffb300` | `#ffa000` | 上下文选项卡顶部指示条 |
| `--fluent-accent` | `#0078d4` | `#2886de` | 选中、链接、主按钮 |
| `--fluent-bg-canvas` | `#ffffff` | `#2c2c2c` | 内容画布 |
| `--fluent-bg-subtle` | `#f3f3f3` | `#202020` | 表头 / 分组背景 |

所有颜色均通过 CSS 变量切换，主题跟随 `data-theme="dark"`。

---

## 🌐 国际化约定

- 新增任何界面文案时，必须同步更新 `src/locales/zh-CN.ts`、`en-US.ts`、`ru-RU.ts`。
- 动态占位符使用 `{name}` 形式，`t(key, params)` 会统一替换。
- 时间、速率、容量单位使用 `common.day` / `common.hour` / `common.min` / `common.sec` 等现有键，禁止硬编码英文。
- Toast 统一使用 `toast.*` 命名空间，并按 `success` / `error` / `info` 传入类型。

---

## 🔌 Transmission RPC 兼容性

- 支持 Transmission 3.x / 4.x 的 JSON-RPC（RPC 版本 16）。
- 3.07 不提供逐 piece 的 `availability`（返回空数组）、`fileCount`、`group`、`primary-mime-type`、`sequentialDownload`，这些字段不会显示为 0。
- 首次请求会收到 `409 Conflict`，客户端自动读取 `X-Transmission-Session-Id` 并重试。
- 长任务（校验、移动目录）通过轮询同步；短任务使用乐观更新 + 服务端确认保护。

---

## 📄 License

[MIT](LICENSE) © 2026 Mightnire
