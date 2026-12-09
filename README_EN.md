# LocalFP

English | [中文](README.md)

**A minimalist, zero-dependency, 100% local-first anti-detect browser launcher & profile manager.**

No account login, no cloud sync, no `npm install`, no profile limits — built for individual users who want clean isolated browser environments powered by the open-source C++-level patched kernel [`fingerprint-chromium`](https://github.com/adryfish/fingerprint-chromium).

---

## Features

- **100% Local Privacy**: All profiles, cookies, and caches stay locally in `./data`. Zero telemetry or cloud sync.
- **Zero Dependencies**: Single-file Node.js backend (`server.mjs`) + vanilla HTML/CSS/JS frontend.
- **Auto GeoIP Alignment**: Detects proxy exit IP before launch and automatically aligns `--timezone`, `--lang`, `--accept-lang`, with `--disable-non-proxied-udp` enabled by default to prevent WebRTC IP leaks.
- **Flexible Network Modes**:
  - Default local HTTP proxy (`http://127.0.0.1:7897`, customizable)
  - **True Direct Mode**: passes `--no-proxy-server` to bypass system proxy
  - Custom HTTP / SOCKS5 proxy
- **Disposable Temp Window**: One-click clean window with a fresh random fingerprint seed that automatically deletes its temp profile directory upon exit.
- **Built-in Extension-Free Welcome Page**: Displays exit IP, live local clock, real-time `Intl` timezone & `navigator.language` verification, UA, and `webdriver` status without installing any browser extensions.
- **Native Screen Resolution**: Inherits your real screen resolution instead of spoofing suspicious dimensions, with Google Search pre-configured.
- **Silent Windows Launcher Source**: Includes C# source (`launcher/launcher.cs`) and `build.bat` to compile a zero-console native `LocalFP.exe` using Windows' built-in `csc.exe`.

---

## Quick Start (Windows)

1. Install [Node.js](https://nodejs.org/) v18+.
2. Download a Windows portable zip (`ungoogled-chromium_*_windows_x64.zip`) from [`adryfish/fingerprint-chromium` Releases](https://github.com/adryfish/fingerprint-chromium/releases) and extract it into `./kernel/`.
   - *Note: `148.0.7778.215` is recommended if a newer build has Windows Canvas crash issues.*
3. Double-click `start.bat` (or run `launcher/build.bat` to compile a silent `LocalFP.exe`), then open `http://127.0.0.1:18888`.

---

## Credits

- Powered by [`adryfish/fingerprint-chromium`](https://github.com/adryfish/fingerprint-chromium) (based on Ungoogled Chromium, BSD-3-Clause). This repository contains only the local manager & launcher and does not redistribute kernel binaries.

## License

[MIT](LICENSE)
