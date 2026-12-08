# LocalFP

[English](README_EN.md) | 中文

**极简、零依赖、100% 纯本地的防指纹浏览器启动器与环境管理器。**

无需登录账号、无需云端同步、无需 `npm install`、无环境数量限制——专为讨厌商业指纹浏览器臃肿与收费墙的个人用户打造。底层直接驱动开源 C++ 级魔改内核 [`fingerprint-chromium`](https://github.com/adryfish/fingerprint-chromium)。

---

## 核心特性

- **100% 纯本地隐私**：所有环境配置、Cookie、缓存全部保存在本地 `./data` 目录，零云端上报。
- **零第三方依赖**：单文件 Node.js 后端（`server.mjs`）+ 纯原生 HTML/CSS/JS 前端，开箱即用。
- **自动按代理出口 IP 对齐环境**：启动前自动检测代理出口归属地，自动对齐 `--timezone`、`--lang`、`--accept-lang`，并默认禁用非代理 UDP（`--disable-non-proxied-udp`）防止 WebRTC 泄露真实 IP。
- **三选一网络模式**：
  - 走本地 Clash（默认 `http://127.0.0.1:7897`，可自由修改）
  - **真正直连（不走 Clash）**：自动附加 `--no-proxy-server`，彻底绕过系统代理
  - 自定义 HTTP / SOCKS5 代理
- **⚡ 一键「用完即焚」临时纯净窗口**：每次随机新指纹 + 自动对齐时区语言，关闭窗口后自动清理临时目录，最适合单次严格风控注册。
- **内置无插件自检欢迎页**：启动时自动打开本地环境信息页，实时展示出口 IP、当地时钟、浏览器实际 `Intl` 时区与语言校验、UA 与 `webdriver` 状态，不安装任何浏览器扩展、零插件痕迹。
- **原生继承本机分辨率**：避免虚假分辨率穿帮；默认预置 Google 搜索，支持自动打开 Google 标签页。
- **附带 Windows 无黑框静默启动器源码**：无需 Visual Studio，用系统自带 `csc.exe` 一键编译出原生 `LocalFP.exe`。

---

## 快速开始（Windows）

### 1. 环境要求
- [Node.js](https://nodejs.org/) v18+（推荐 v20 / v22 / v24）

### 2. 下载防指纹 Chromium 内核
前往 [`adryfish/fingerprint-chromium` Releases](https://github.com/adryfish/fingerprint-chromium/releases) 下载 Windows 免安装版压缩包（`ungoogled-chromium_*_windows_x64.zip`）：

> **提示**：如遇到某个新版在 Windows 下打开检测站崩溃（例如 `150.0.7871.186` 的已知 Canvas 崩溃 Issue），推荐优先使用稳定版 **`148.0.7778.215`** 或作者后续修复版本。

将压缩包解压到项目根目录的 `kernel/` 文件夹下，确保目录结构类似：
```text
LocalFP/
├── kernel/
│   └── ungoogled-chromium_148.0.7778.215-1.1_windows_x64/
│       └── chrome.exe
├── public/
│   ├── index.html
│   └── welcome.html
├── launcher/
│   ├── launcher.cs
│   └── build.bat
├── server.mjs
├── start.bat
└── stop.bat
```

### 3. 启动管理面板
- **方式 A（直接启动）**：双击 `start.bat`，会自动打开 `http://127.0.0.1:18888`。
- **方式 B（编译无黑框静默 `.exe`）**：
  1. （可选）把你喜欢的图标命名为 `icon.ico` 放到 `launcher/` 目录下；
  2. 双击运行 `launcher/build.bat`，即可在根目录生成 `LocalFP.exe`；
  3. 以后双击 `LocalFP.exe` 即可无黑框静默启动并打开面板（可创建快捷方式放到桌面或开始菜单）。
  4. 如需关闭后台常驻服务，双击 `stop.bat` 即可。

---

## 致谢

- 浏览器防指纹内核由开源项目 [`adryfish/fingerprint-chromium`](https://github.com/adryfish/fingerprint-chromium)（基于 Ungoogled Chromium，BSD-3-Clause）提供。本项目仅包含本地管理面板与启动器代码，不分发任何内核二进制文件。

## License

[MIT](LICENSE)
