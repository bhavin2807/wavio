const { app, BrowserWindow, session, shell, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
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

  // Inject YouTube iOS UA for direct 4K InnerTube/googlevideo & IPTV UA for raw HTTP live portals
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["http://*/*", "https://*/*"] },
    (details, callback) => {
      const url = details.url || "";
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

  win.loadFile(path.join(__dirname, "renderer/index.html"));
}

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
        "--network-caching=1200",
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

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
