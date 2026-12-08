import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 18888;
const HOST = '127.0.0.1';
const KERNEL_DIR = path.join(__dirname, 'kernel');
const DATA_DIR = path.join(__dirname, 'data');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const USER_DATA_ROOT = path.join(DATA_DIR, 'user_data');
const TEMP_DATA_ROOT = path.join(DATA_DIR, 'temp');
const PUBLIC_DIR = path.join(__dirname, 'public');

const DEFAULT_PROXY = 'http://127.0.0.1:7897';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(USER_DATA_ROOT, { recursive: true });
fs.mkdirSync(TEMP_DATA_ROOT, { recursive: true });

// Track running browser processes: profileId -> { proc, pid, startedAt, isTemp, tempDir, lastIpInfo, args }
const runningMap = new Map();

// Country code to realistic browser lang & accept-lang mapping
const COUNTRY_LANG_MAP = {
  US: { lang: 'en-US', acceptLang: 'en-US,en' },
  GB: { lang: 'en-GB', acceptLang: 'en-GB,en' },
  CA: { lang: 'en-CA', acceptLang: 'en-CA,en' },
  AU: { lang: 'en-AU', acceptLang: 'en-AU,en' },
  NZ: { lang: 'en-NZ', acceptLang: 'en-NZ,en' },
  SG: { lang: 'en-SG', acceptLang: 'en-SG,en' },
  IE: { lang: 'en-IE', acceptLang: 'en-IE,en' },
  JP: { lang: 'ja-JP', acceptLang: 'ja-JP,ja,en-US,en' },
  KR: { lang: 'ko-KR', acceptLang: 'ko-KR,ko,en-US,en' },
  TW: { lang: 'zh-TW', acceptLang: 'zh-TW,zh,en-US,en' },
  HK: { lang: 'zh-HK', acceptLang: 'zh-HK,zh,en-US,en' },
  CN: { lang: 'zh-CN', acceptLang: 'zh-CN,zh,en' },
  DE: { lang: 'de-DE', acceptLang: 'de-DE,de,en-US,en' },
  FR: { lang: 'fr-FR', acceptLang: 'fr-FR,fr,en-US,en' },
  NL: { lang: 'nl-NL', acceptLang: 'nl-NL,nl,en-US,en' },
  ES: { lang: 'es-ES', acceptLang: 'es-ES,es,en-US,en' },
  IT: { lang: 'it-IT', acceptLang: 'it-IT,it,en-US,en' },
  PT: { lang: 'pt-PT', acceptLang: 'pt-PT,pt,en-US,en' },
  BR: { lang: 'pt-BR', acceptLang: 'pt-BR,pt,en-US,en' },
  RU: { lang: 'ru-RU', acceptLang: 'ru-RU,ru,en-US,en' },
  TR: { lang: 'tr-TR', acceptLang: 'tr-TR,tr,en-US,en' },
  IN: { lang: 'en-IN', acceptLang: 'en-IN,en' },
  PH: { lang: 'en-PH', acceptLang: 'en-PH,en' },
  MY: { lang: 'ms-MY', acceptLang: 'ms-MY,ms,en-US,en' },
  TH: { lang: 'th-TH', acceptLang: 'th-TH,th,en-US,en' },
  VN: { lang: 'vi-VN', acceptLang: 'vi-VN,vi,en-US,en' },
  ID: { lang: 'id-ID', acceptLang: 'id-ID,id,en-US,en' },
  CH: { lang: 'de-CH', acceptLang: 'de-CH,de,en-US,en' },
  SE: { lang: 'sv-SE', acceptLang: 'sv-SE,sv,en-US,en' },
  NO: { lang: 'nb-NO', acceptLang: 'nb-NO,nb,en-US,en' },
  FI: { lang: 'fi-FI', acceptLang: 'fi-FI,fi,en-US,en' },
  PL: { lang: 'pl-PL', acceptLang: 'pl-PL,pl,en-US,en' },
  UA: { lang: 'uk-UA', acceptLang: 'uk-UA,uk,en-US,en' },
  MX: { lang: 'es-MX', acceptLang: 'es-MX,es,en-US,en' },
  AR: { lang: 'es-AR', acceptLang: 'es-AR,es,en-US,en' },
};

function findChromeExe(dir = KERNEL_DIR) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isFile() && e.name.toLowerCase() === 'chrome.exe') {
      return full;
    }
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      const found = findChromeExe(path.join(dir, e.name));
      if (found) return found;
    }
  }
  return null;
}

function randomSeed() {
  return crypto.randomInt(100000000, 2147483647);
}

function loadProfiles() {
  if (!fs.existsSync(PROFILES_FILE)) {
    const initial = [
      {
        id: 'default-us',
        name: '常用干净环境 #1',
        note: '走 Clash 代理，自动对齐出口 IP 时区与语言',
        fingerprint: randomSeed(),
        brand: 'Chrome',
        platform: 'windows',
        hardwareConcurrency: 0,
        proxy: DEFAULT_PROXY,
        autoGeo: true,
        timezone: 'America/Los_Angeles',
        lang: 'en-US',
        acceptLang: 'en-US,en',
        disableSpoofing: [],
        startUrl: 'https://www.browserscan.net/',
        createdAt: new Date().toISOString(),
      },
    ];
    saveProfiles(initial);
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveProfiles(profiles) {
  fs.writeFileSync(PROFILES_FILE, JSON.stringify(profiles, null, 2), 'utf8');
}

// HTTP GET through an HTTP proxy (like Clash 127.0.0.1:7897) or direct
function httpGetJson(targetUrl, proxyUrl, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const target = new URL(targetUrl);
    let settled = false;
    const done = (err, val) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(val);
    };

    const timer = setTimeout(() => done(new Error('请求超时')), timeoutMs);

    if (proxyUrl && proxyUrl.trim()) {
      let proxy;
      try {
        proxy = new URL(proxyUrl.includes('://') ? proxyUrl.trim() : `http://${proxyUrl.trim()}`);
      } catch {
        clearTimeout(timer);
        return done(new Error('代理地址格式无效'));
      }

      if (proxy.protocol === 'http:' || proxy.protocol === 'https:') {
        if (target.protocol === 'http:') {
          const req = http.request(
            {
              host: proxy.hostname,
              port: Number(proxy.port) || 80,
              method: 'GET',
              path: targetUrl,
              headers: {
                Host: target.host,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150.0.0.0',
              },
            },
            (res) => {
              let body = '';
              res.on('data', (c) => (body += c));
              res.on('end', () => {
                clearTimeout(timer);
                try {
                  done(null, JSON.parse(body));
                } catch {
                  done(new Error('解析 JSON 失败'));
                }
              });
            }
          );
          req.on('error', (e) => {
            clearTimeout(timer);
            done(e);
          });
          req.end();
          return;
        } else {
          // HTTPS via HTTP CONNECT tunnel
          const connectReq = http.request({
            host: proxy.hostname,
            port: Number(proxy.port) || 80,
            method: 'CONNECT',
            path: `${target.hostname}:${target.port || 443}`,
          });
          connectReq.on('connect', (res, socket) => {
            if (res.statusCode !== 200) {
              clearTimeout(timer);
              socket.destroy();
              return done(new Error(`代理 CONNECT 失败: ${res.statusCode}`));
            }
            const req = https.request(
              {
                socket,
                servername: target.hostname,
                hostname: target.hostname,
                path: target.pathname + target.search,
                method: 'GET',
                headers: {
                  Host: target.host,
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150.0.0.0',
                },
              },
              (resp) => {
                let body = '';
                resp.on('data', (c) => (body += c));
                resp.on('end', () => {
                  clearTimeout(timer);
                  try {
                    done(null, JSON.parse(body));
                  } catch {
                    done(new Error('解析 JSON 失败'));
                  }
                });
              }
            );
            req.on('error', (e) => {
              clearTimeout(timer);
              done(e);
            });
            req.end();
          });
          connectReq.on('error', (e) => {
            clearTimeout(timer);
            done(e);
          });
          connectReq.end();
          return;
        }
      }
    }

    // Direct request (or fallback)
    const mod = target.protocol === 'https:' ? https : http;
    const req = mod.get(
      targetUrl,
      { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150.0.0.0' } },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          clearTimeout(timer);
          try {
            done(null, JSON.parse(body));
          } catch {
            done(new Error('解析 JSON 失败'));
          }
        });
      }
    );
    req.on('error', (e) => {
      clearTimeout(timer);
      done(e);
    });
  });
}

async function detectProxyGeo(proxyUrl) {
  const effectiveProxy = !proxyUrl || proxyUrl.trim() === '' || proxyUrl.trim() === 'direct' ? '' : proxyUrl.trim();
  // Primary: ip-api.com (HTTP, super fast through Clash HTTP proxy or direct)
  try {
    const data = await httpGetJson(
      'http://ip-api.com/json/?fields=status,message,country,countryCode,regionName,city,timezone,isp,query',
      effectiveProxy,
      7000
    );
    if (data && data.status === 'success') {
      const langInfo = COUNTRY_LANG_MAP[data.countryCode] || { lang: 'en-US', acceptLang: 'en-US,en' };
      return {
        ok: true,
        ip: data.query,
        country: data.country,
        countryCode: data.countryCode,
        region: data.regionName,
        city: data.city,
        isp: data.isp,
        timezone: data.timezone || 'America/Los_Angeles',
        lang: langInfo.lang,
        acceptLang: langInfo.acceptLang,
      };
    }
  } catch {
    // fallback below
  }

  // Fallback: ipwho.is (HTTPS)
  try {
    const data = await httpGetJson('https://ipwho.is/', effectiveProxy, 8000);
    if (data && data.success) {
      const cc = data.country_code || 'US';
      const langInfo = COUNTRY_LANG_MAP[cc] || { lang: 'en-US', acceptLang: 'en-US,en' };
      return {
        ok: true,
        ip: data.ip,
        country: data.country,
        countryCode: cc,
        region: data.region,
        city: data.city,
        isp: data.connection?.isp || '',
        timezone: data.timezone?.id || 'America/Los_Angeles',
        lang: langInfo.lang,
        acceptLang: langInfo.acceptLang,
      };
    }
  } catch (err) {
    return { ok: false, error: `检测出口 IP 失败: ${err.message}` };
  }

  return { ok: false, error: '无法获取出口 IP 信息，请检查 Clash 是否开启及代理端口是否正确' };
}

function ensureDefaultSearchGoogle(userDataDir) {
  const defaultDir = path.join(userDataDir, 'Default');
  const prefFile = path.join(defaultDir, 'Preferences');
  if (fs.existsSync(prefFile)) return;
  fs.mkdirSync(defaultDir, { recursive: true });
  const initialPrefs = {
    default_search_provider_data: {
      template_url_data: {
        short_name: 'Google',
        keyword: 'google.com',
        url: 'https://www.google.com/search?q={searchTerms}',
        suggestions_url: 'https://www.google.com/complete/search?client=chrome&q={searchTerms}',
        favicon_url: 'https://www.google.com/favicon.ico',
        prepopulate_id: 1,
        is_active: 1,
        safe_for_autoreplace: true,
      },
    },
  };
  fs.writeFileSync(prefFile, JSON.stringify(initialPrefs, null, 2), 'utf8');
}

async function launchBrowser(profile, { isTemp = false, openUrl = '' } = {}) {
  const chromeExe = findChromeExe();
  if (!chromeExe) {
    throw new Error(`未在 ${KERNEL_DIR} 中找到 chrome.exe，请先确认内核已解压`);
  }

  if (!isTemp && runningMap.has(profile.id)) {
    throw new Error('该环境已在运行中');
  }

  let timezone = profile.timezone || 'America/Los_Angeles';
  let lang = profile.lang || 'en-US';
  let acceptLang = profile.acceptLang || 'en-US,en';
  let geoInfo = null;

  if (profile.autoGeo) {
    geoInfo = await detectProxyGeo(profile.proxy || '');
    if (geoInfo.ok) {
      timezone = geoInfo.timezone;
      lang = geoInfo.lang;
      acceptLang = geoInfo.acceptLang;
    }
  }

  const runId = isTemp ? `temp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}` : profile.id;
  const userDataDir = isTemp
    ? path.join(TEMP_DATA_ROOT, runId)
    : path.join(USER_DATA_ROOT, profile.id);
  fs.mkdirSync(userDataDir, { recursive: true });
  ensureDefaultSearchGoogle(userDataDir);

  const args = [
    `--user-data-dir=${userDataDir}`,
    `--fingerprint=${profile.fingerprint || randomSeed()}`,
    `--fingerprint-platform=${profile.platform || 'windows'}`,
    `--fingerprint-brand=${profile.brand || 'Chrome'}`,
    `--timezone=${timezone}`,
    `--lang=${lang}`,
    `--accept-lang=${acceptLang}`,
    '--disable-non-proxied-udp',
    '--no-first-run',
    '--no-default-browser-check',
    '--start-maximized',
  ];

  if (profile.hardwareConcurrency && Number(profile.hardwareConcurrency) > 0) {
    args.push(`--fingerprint-hardware-concurrency=${Number(profile.hardwareConcurrency)}`);
  }

  if (Array.isArray(profile.disableSpoofing) && profile.disableSpoofing.length > 0) {
    args.push(`--disable-spoofing=${profile.disableSpoofing.join(',')}`);
  }

  const rawProxy = (profile.proxy || '').trim();
  const isDirect = !rawProxy || rawProxy === 'direct';

  if (isDirect) {
    args.push('--no-proxy-server');
  } else {
    args.push(`--proxy-server=${rawProxy}`);
  }

  // Always open built-in welcome info page + Google, plus optional extra targetUrl
  args.push(`http://${HOST}:${PORT}/welcome?id=${encodeURIComponent(runId)}`);
  args.push('https://www.google.com/');
  const targetUrl = (openUrl || profile.startUrl || '').trim();
  if (targetUrl && targetUrl !== 'https://www.google.com/' && targetUrl !== 'https://www.google.com') {
    args.push(targetUrl);
  }

  const proc = spawn(chromeExe, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  proc.unref();
  const pid = proc.pid;

  const entry = {
    id: runId,
    name: isTemp ? '临时纯净窗口（用完即焚）' : profile.name,
    fingerprint: profile.fingerprint || '',
    proc,
    pid,
    startedAt: new Date().toISOString(),
    isTemp,
    tempDir: isTemp ? userDataDir : null,
    geoInfo,
    effective: { timezone, lang, acceptLang, proxy: isDirect ? '直连（不走 Clash）' : rawProxy },
  };

  runningMap.set(runId, entry);

  const cleanupOnExit = () => {
    runningMap.delete(runId);
    if (isTemp && userDataDir) {
      setTimeout(() => {
        try {
          fs.rmSync(userDataDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      }, 1500);
    }
  };

  proc.on('exit', cleanupOnExit);

  return {
    id: runId,
    pid,
    isTemp,
    geoInfo,
    effective: entry.effective,
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const payload = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, `http://${HOST}:${PORT}`);
  const pathname = parsed.pathname;

  try {
    // Static UI
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    // Built-in Welcome / Env Check Page
    if (req.method === 'GET' && pathname === '/welcome') {
      const html = fs.readFileSync(path.join(PUBLIC_DIR, 'welcome.html'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    // Get running session info for welcome page
    if (req.method === 'GET' && pathname.startsWith('/api/session/')) {
      const id = decodeURIComponent(pathname.slice('/api/session/'.length));
      const run = runningMap.get(id);
      if (!run) return sendJson(res, 404, { ok: false, error: 'Session not found' });
      return sendJson(res, 200, {
        ok: true,
        session: {
          id: run.id,
          name: run.name,
          fingerprint: run.fingerprint,
          isTemp: run.isTemp,
          geoInfo: run.geoInfo,
          effective: run.effective,
        },
      });
    }

    // Status & system info
    if (req.method === 'GET' && pathname === '/api/status') {
      const chromeExe = findChromeExe();
      const running = Array.from(runningMap.values()).map((r) => ({
        id: r.id,
        name: r.name,
        pid: r.pid,
        startedAt: r.startedAt,
        isTemp: r.isTemp,
        geoInfo: r.geoInfo,
        effective: r.effective,
      }));
      return sendJson(res, 200, {
        kernelReady: Boolean(chromeExe),
        kernelPath: chromeExe,
        defaultProxy: DEFAULT_PROXY,
        dataDir: DATA_DIR,
        running,
      });
    }

    // Check proxy IP / Geo
    if (req.method === 'POST' && pathname === '/api/check-proxy') {
      const body = await readBody(req);
      const proxy = body.proxy !== undefined ? body.proxy : DEFAULT_PROXY;
      const result = await detectProxyGeo(proxy);
      return sendJson(res, 200, result);
    }

    // List profiles
    if (req.method === 'GET' && pathname === '/api/profiles') {
      const profiles = loadProfiles().map((p) => {
        const run = runningMap.get(p.id);
        return {
          ...p,
          running: Boolean(run),
          pid: run?.pid || null,
          effective: run?.effective || null,
          geoInfo: run?.geoInfo || null,
        };
      });
      return sendJson(res, 200, { profiles });
    }

    // Create profile
    if (req.method === 'POST' && pathname === '/api/profiles') {
      const body = await readBody(req);
      const profiles = loadProfiles();
      const newProfile = {
        id: `p-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: (body.name || `环境 #${profiles.length + 1}`).trim(),
        note: (body.note || '').trim(),
        fingerprint: Number(body.fingerprint) || randomSeed(),
        brand: body.brand || 'Chrome',
        platform: body.platform || 'windows',
        hardwareConcurrency: Number(body.hardwareConcurrency) || 0,
        proxy: body.proxy !== undefined ? body.proxy.trim() : DEFAULT_PROXY,
        autoGeo: body.autoGeo !== false,
        timezone: body.timezone || 'America/Los_Angeles',
        lang: body.lang || 'en-US',
        acceptLang: body.acceptLang || 'en-US,en',
        disableSpoofing: Array.isArray(body.disableSpoofing) ? body.disableSpoofing : [],
        startUrl: (body.startUrl || '').trim(),
        createdAt: new Date().toISOString(),
      };
      profiles.unshift(newProfile);
      saveProfiles(profiles);
      return sendJson(res, 200, { ok: true, profile: newProfile });
    }

    // Update profile
    if (req.method === 'PUT' && pathname.startsWith('/api/profiles/')) {
      const id = decodeURIComponent(pathname.slice('/api/profiles/'.length));
      const body = await readBody(req);
      const profiles = loadProfiles();
      const idx = profiles.findIndex((p) => p.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: '环境不存在' });
      profiles[idx] = {
        ...profiles[idx],
        name: body.name !== undefined ? body.name.trim() : profiles[idx].name,
        note: body.note !== undefined ? body.note.trim() : profiles[idx].note,
        fingerprint: body.fingerprint ? Number(body.fingerprint) : profiles[idx].fingerprint,
        brand: body.brand || profiles[idx].brand,
        platform: body.platform || profiles[idx].platform,
        hardwareConcurrency:
          body.hardwareConcurrency !== undefined
            ? Number(body.hardwareConcurrency) || 0
            : profiles[idx].hardwareConcurrency,
        proxy: body.proxy !== undefined ? body.proxy.trim() : profiles[idx].proxy,
        autoGeo: body.autoGeo !== undefined ? Boolean(body.autoGeo) : profiles[idx].autoGeo,
        timezone: body.timezone || profiles[idx].timezone,
        lang: body.lang || profiles[idx].lang,
        acceptLang: body.acceptLang || profiles[idx].acceptLang,
        disableSpoofing: Array.isArray(body.disableSpoofing)
          ? body.disableSpoofing
          : profiles[idx].disableSpoofing,
        startUrl: body.startUrl !== undefined ? body.startUrl.trim() : profiles[idx].startUrl,
      };
      saveProfiles(profiles);
      return sendJson(res, 200, { ok: true, profile: profiles[idx] });
    }

    // Delete profile
    if (req.method === 'DELETE' && pathname.startsWith('/api/profiles/')) {
      const id = decodeURIComponent(pathname.slice('/api/profiles/'.length));
      if (runningMap.has(id)) {
        return sendJson(res, 400, { ok: false, error: '请先关闭该环境窗口再删除' });
      }
      const profiles = loadProfiles();
      const next = profiles.filter((p) => p.id !== id);
      saveProfiles(next);
      const dir = path.join(USER_DATA_ROOT, id);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      return sendJson(res, 200, { ok: true });
    }

    // Launch saved profile
    if (req.method === 'POST' && pathname.startsWith('/api/launch/')) {
      const id = decodeURIComponent(pathname.slice('/api/launch/'.length));
      const body = await readBody(req);
      const profile = loadProfiles().find((p) => p.id === id);
      if (!profile) return sendJson(res, 404, { ok: false, error: '环境不存在' });
      const info = await launchBrowser(profile, { isTemp: false, openUrl: body.openUrl || '' });
      return sendJson(res, 200, { ok: true, ...info });
    }

    // Launch disposable temp window
    if (req.method === 'POST' && pathname === '/api/launch-temp') {
      const body = await readBody(req);
      const tempProfile = {
        id: 'temp',
        name: '临时纯净窗口',
        fingerprint: randomSeed(),
        brand: 'Chrome',
        platform: 'windows',
        hardwareConcurrency: 0,
        proxy: body.proxy !== undefined ? body.proxy.trim() : DEFAULT_PROXY,
        autoGeo: body.autoGeo !== false,
        timezone: body.timezone || 'America/Los_Angeles',
        lang: body.lang || 'en-US',
        acceptLang: body.acceptLang || 'en-US,en',
        disableSpoofing: Array.isArray(body.disableSpoofing) ? body.disableSpoofing : [],
        startUrl: body.startUrl !== undefined ? body.startUrl.trim() : '',
      };
      const info = await launchBrowser(tempProfile, { isTemp: true });
      return sendJson(res, 200, { ok: true, ...info });
    }

    // Stop a running window
    if (req.method === 'POST' && pathname.startsWith('/api/stop/')) {
      const id = decodeURIComponent(pathname.slice('/api/stop/'.length));
      const run = runningMap.get(id);
      if (!run) return sendJson(res, 404, { ok: false, error: '该环境未在运行' });
      try {
        if (run.proc) {
          run.proc.kill();
        } else if (run.pid) {
          if (process.platform === 'win32') {
            spawn('taskkill.exe', ['/PID', String(run.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
          } else {
            process.kill(run.pid);
          }
        }
      } catch {
        // ignore
      }
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { ok: false, error: 'Not Found' });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || 'Internal Error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n================================================`);
  console.log(`  LocalFP 纯本地防指纹浏览器管理器已启动`);
  console.log(`  管理面板: http://${HOST}:${PORT}`);
  console.log(`  数据目录: ${DATA_DIR}`);
  console.log(`  默认代理: ${DEFAULT_PROXY} (Clash)`);
  console.log(`================================================\n`);
});
