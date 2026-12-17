const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bhavinDesktop", {
  getBuildConfig: () => ipcRenderer.invoke("bhavin:getBuildConfig"),
  setUserAgent: (ua) => ipcRenderer.invoke("bhavin:setUserAgent", ua),
  openExternal: (url) => ipcRenderer.invoke("bhavin:openExternal", url),
  openInVlc: (url) => ipcRenderer.invoke("bhavin:openInVlc", url),
  platform: process.platform,
});
