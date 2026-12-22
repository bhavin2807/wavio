const { app, BrowserWindow, session, shell, ipcMain, screen } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

// Enable hardware HEVC/H.264/VP9 GPU decoding, zero-copy video, and background playback
app.commandLine.appendSwitch(
  "enable-features",
  "PlatformHEVCDecoderSupport,VaapiVideoDecoder,HardwareMediaKeyHandling",
);
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-renderer-backgrounding");

let customUserAgent =
  "IPTVSmartersPro/3.1.5.1 (Linux;Android 14) ExoPlayerLib/2.19.1";

const IOS_YT_UA =
  "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

let localServerPort = 0;
let vlcWallProcs = [];

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

/**
 * Serves desktop renderer over a FIXED loopback origin http://127.0.0.1:47821
 * (a Chromium Secure Context) so Windows & macOS Microphone
 * (navigator.mediaDevices.getUserMedia + MediaRecorder), WebAudio DSP,
 * AND persistent localStorage (auto-login, VPN mode, presets) survive restarts!
 */
function startLocalRendererServer() {
  const baseDir = path.resolve(__dirname);
  const candidatePorts = [47821, 47822, 47823, 47824, 0];

  return new Promise((resolve) => {
    const tryPort = (idx) => {
      const port = candidatePorts[idx] ?? 0;
      const srv = http.createServer((req, res) => {
        try {
          const cleanPath = decodeURIComponent((req.url || "/").split("?")[0]);
          const rel = cleanPath === "/" ? "/renderer/index.html" : cleanPath;
          const full = path.resolve(baseDir, "." + rel);
          if (!full.startsWith(baseDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
            res.writeHead(404);
            res.end("Not found");
            return;
          }
          const ext = path.extname(full).toLowerCase();
          res.writeHead(200, { "Content-Type": MIME_MAP[ext] || "application/octet-stream" });
          fs.createReadStream(full).pipe(res);
        } catch {
          res.writeHead(500);
          res.end("Server error");
        }
      });
      srv.once("error", () => {
        if (idx + 1 < candidatePorts.length) {
          tryPort(idx + 1);
        } else {
          resolve(0);
        }
      });
      srv.listen(port, "127.0.0.1", () => {
        const addr = srv.address();
        localServerPort = typeof addr === "object" && addr ? addr.port : 0;
        resolve(localServerPort);
      });
    };
    tryPort(0);
  });
}

function loadBuildConfig() {
  try {
    const p = path.join(__dirname, "build-config.json");
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf-8"));
    }
  } catch {}
  return {
    edition: process.env.BHAVIN_EDITION || "friends",
    nuvioAnonKey: process.env.BHAVIN_NUVIO_ANON_KEY || "",
    autoUser: "",
    autoPass: "",
  };
}

function closeAllVlcWallProcs() {
  for (const child of vlcWallProcs) {
    try {
      child.kill();
    } catch {}
  }
  vlcWallProcs = [];
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: "#0e1015",
    title: "Bhavin Super-App",
    icon: path.join(__dirname, "assets/icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
      backgroundThrottling: false,
    },
  });

  // Grant microphone, audio capture & fullscreen permissions cleanly for Voice Search
  const allowedPerms = new Set([
    "media",
    "audioCapture",
    "microphone",
    "fullscreen",
    "pointerLock",
    "clipboard-read",
    "clipboard-sanitized-write",
  ]);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(allowedPerms.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return allowedPerms.has(permission);
  });
  if (typeof session.defaultSession.setDevicePermissionHandler === "function") {
    session.defaultSession.setDevicePermissionHandler(() => true);
  }

  // Inject YouTube iOS UA for direct 4K InnerTube/googlevideo & IPTV UA for raw HTTP live portals
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["http://*/*", "https://*/*"] },
    (details, callback) => {
      const url = details.url || "";
      // Authenticate the MA Hub VPN proxy / HLS requests (Chromium fetches and
      // video tags cannot attach per-request headers).
      let reqHost = "";
      try { reqHost = new URL(url).hostname; } catch {}
      if ((reqHost === "bhavin.lat" || reqHost.endsWith(".bhavin.lat")) && bhavinAuthToken) {
        const hasAuth = Object.keys(details.requestHeaders || {}).some((k) => k.toLowerCase() === "authorization");
        if (!hasAuth) details.requestHeaders["Authorization"] = `Bearer ${bhavinAuthToken}`;
      }
      if (url.includes("youtube.com/youtubei") || url.includes("googlevideo.com")) {
        details.requestHeaders["User-Agent"] = IOS_YT_UA;
        if (url.includes("googlevideo.com")) {
          delete details.requestHeaders["Origin"];
          delete details.requestHeaders["Referer"];
        }
      } else if (
        url.startsWith("http://") &&
        !url.includes("bhavin.lat") &&
        !url.includes("127.0.0.1") &&
        !url.includes("localhost")
      ) {
        details.requestHeaders["User-Agent"] = customUserAgent;
      }
      callback({ requestHeaders: details.requestHeaders });
    },
  );

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (localServerPort > 0) {
    win.loadURL(`http://127.0.0.1:${localServerPort}/renderer/index.html`);
  } else {
    win.loadFile(path.join(__dirname, "renderer/index.html"));
  }
}

let bhavinAuthToken = "";
ipcMain.handle("bhavin:setAuthToken", (_ev, token) => {
  bhavinAuthToken = typeof token === "string" ? token : "";
  return true;
});
ipcMain.handle("bhavin:getBuildConfig", () => loadBuildConfig());
ipcMain.handle("bhavin:setUserAgent", (_ev, ua) => {
  if (typeof ua === "string" && ua.trim()) customUserAgent = ua.trim();
  return customUserAgent;
});
ipcMain.handle("bhavin:openExternal", (_ev, url) => {
  if (typeof url === "string" && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
});
function findVlcBinary() {
  const candidates = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, "vlc", "vlc.exe"));
    candidates.push(path.join(process.resourcesPath, "vlc", "vlc"));
  }
  candidates.push(path.join(__dirname, "vlc", "vlc.exe"));
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\VideoLAN\\VLC\\vlc.exe",
      "C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe",
    );
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/VLC.app/Contents/MacOS/VLC");
  } else {
    candidates.push("/usr/bin/vlc", "/usr/bin/mpv");
  }
  for (const bin of candidates) {
    try {
      if (fs.existsSync(bin)) return bin;
    } catch {}
  }
  return null;
}

ipcMain.handle("bhavin:hasVlc", () => Boolean(findVlcBinary()));

ipcMain.handle("bhavin:openInVlc", (_ev, url, opts = {}) => {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return false;
  const bin = findVlcBinary();
  if (bin) {
    try {
      const args = [
        "--avcodec-hw=any",
        "--network-caching=1400",
        "--file-caching=1000",
        "--http-reconnect",
        "--no-video-title-show",
      ];
      if (opts && typeof opts.title === "string" && opts.title.trim()) {
        args.push(`--meta-title=${opts.title.trim()}`);
      }
      if (url.startsWith("http://") && !url.includes("bhavin.lat")) {
        args.push(`--http-user-agent=${customUserAgent}`);
      }
      args.push(url);
      const child = spawn(bin, args, {
        detached: true,
        stdio: "ignore",
        cwd: path.dirname(bin),
      });
      child.unref();
      return true;
    } catch {}
  }
  shell.openExternal(url);
  return false;
});

ipcMain.handle("bhavin:closeVlcWall", () => {
  closeAllVlcWallProcs();
  return true;
});

ipcMain.handle("bhavin:openVlcWall", (_ev, items = [], layout = "4") => {
  const bin = findVlcBinary();
  if (!bin || !Array.isArray(items) || !items.length) return false;
  closeAllVlcWallProcs();

  const wa = screen.getPrimaryDisplay().workArea;
  const count = Math.min(items.length, layout === "9" ? 9 : layout === "6" || layout === "1+5" ? 6 : layout === "2" ? 2 : 4);
  const cols = layout === "2" ? 2 : layout === "4" ? 2 : 3;
  const rows = layout === "2" ? 1 : layout === "4" ? 2 : layout === "9" ? 3 : 2;
  const cellW = Math.max(320, Math.floor(wa.width / cols));
  const cellH = Math.max(200, Math.floor(wa.height / rows));

  for (let i = 0; i < count; i++) {
    const it = items[i];
    if (!it || typeof it.url !== "string" || !/^https?:\/\//i.test(it.url)) continue;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = wa.x + col * cellW;
    const y = wa.y + row * cellH;
    const args = [
      "--intf=dummy",
      "--dummy-quiet",
      "--no-one-instance",
      "--avcodec-hw=any",
      "--network-caching=2000",
      "--live-caching=1800",
      "--http-reconnect",
      "--no-video-title-show",
      "--no-video-deco",
      `--video-x=${x}`,
      `--video-y=${y}`,
      `--width=${cellW}`,
      `--height=${cellH}`,
      `--meta-title=${it.title || `Tile ${i + 1}`}`,
    ];
    if (it.muted) args.push("--no-audio");
    if (it.url.startsWith("http://") && !it.url.includes("bhavin.lat")) {
      args.push(`--http-user-agent=${customUserAgent}`);
    }
    args.push(it.url);
    try {
      const child = spawn(bin, args, {
        detached: false,
        stdio: "ignore",
        cwd: path.dirname(bin),
      });
      vlcWallProcs.push(child);
    } catch {}
  }
  return vlcWallProcs.length > 0;
});

app.whenReady().then(async () => {
  await startLocalRendererServer();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  closeAllVlcWallProcs();
});

app.on("window-all-closed", () => {
  closeAllVlcWallProcs();
  if (process.platform !== "darwin") app.quit();
});
