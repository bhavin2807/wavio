const { app, BrowserWindow, session, shell, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

let customUserAgent =
  "IPTVSmartersPro/3.1.5.1 (Linux;Android 14) ExoPlayerLib/2.19.1";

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
    },
  });

  // Inject IPTV-compatible headers cleanly for live TV portals & media streams
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["http://*/*", "https://*/*"] },
    (details, callback) => {
      const url = details.url || "";
      const isApi =
        url.includes("ma.bhavin.lat") ||
        url.includes("api.nuvio.tv") ||
        url.includes("api.introdb.app");
      if (!isApi && !details.requestHeaders["User-Agent"]) {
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

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
