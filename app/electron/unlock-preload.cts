import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("unlock", {
  submitPassword: (password: string) =>
    ipcRenderer.invoke("daemon:disarm-password", { password }),
});
