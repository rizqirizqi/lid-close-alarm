import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("lidAlarm", {
  startDaemon: () => ipcRenderer.invoke("daemon:start"),
  stopDaemon: () => ipcRenderer.invoke("daemon:stop"),
  getStatus: () => ipcRenderer.invoke("daemon:status"),
  getConfig: () => ipcRenderer.invoke("daemon:config:get"),
  updateConfig: (body: unknown) => ipcRenderer.invoke("daemon:config:put", body),
  setPassword: (body: unknown) => ipcRenderer.invoke("daemon:password", body),
  arm: () => ipcRenderer.invoke("daemon:arm"),
  disarm: () => ipcRenderer.invoke("daemon:disarm"),
  disarmWithPassword: (body: unknown) => ipcRenderer.invoke("daemon:disarm-password", body),
  disableProtection: (body: unknown) => ipcRenderer.invoke("daemon:disable-protection", body),
  testAlarm: () => ipcRenderer.invoke("daemon:test-alarm"),
  simulateLidClose: () => ipcRenderer.invoke("daemon:simulate-lid-close"),
  resetPasswordWithAdmin: () => ipcRenderer.invoke("daemon:reset-password-admin"),
  installService: () => ipcRenderer.invoke("daemon:install"),
  uninstallService: () => ipcRenderer.invoke("daemon:uninstall"),
  getAutostartStatus: () => ipcRenderer.invoke("daemon:autostart-status"),
  ensureAutostart: () => ipcRenderer.invoke("daemon:ensure-autostart"),
  getPaths: () => ipcRenderer.invoke("app:paths"),
  openConfigDir: () => ipcRenderer.invoke("app:open-config-dir"),
});
