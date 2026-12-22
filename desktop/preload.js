const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bhavinDesktop", {
  getBuildConfig: () => ipcRenderer.invoke("bhavin:getBuildConfig"),
  setAuthToken: (token) => ipcRenderer.invoke("bhavin:setAuthToken", token || ""),
  setUserAgent: (ua) => ipcRenderer.invoke("bhavin:setUserAgent", ua),
  openExternal: (url) => ipcRenderer.invoke("bhavin:openExternal", url),
  hasVlc: () => ipcRenderer.invoke("bhavin:hasVlc"),
  openInVlc: (url, opts) => ipcRenderer.invoke("bhavin:openInVlc", url, opts),
  openVlcWall: (items, layout) => ipcRenderer.invoke("bhavin:openVlcWall", items, layout),
  closeVlcWall: () => ipcRenderer.invoke("bhavin:closeVlcWall"),
  platform: process.platform,
});
