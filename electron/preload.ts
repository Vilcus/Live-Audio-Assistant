import { contextBridge, ipcRenderer } from "electron";
import type { AppSettings } from "./main";

contextBridge.exposeInMainWorld("assistantAPI", {
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke("settings:get"),
  saveSettings: (patch: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke("settings:save", patch),
  setClickThrough: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke("overlay:set-click-through", enabled),
  resizeBy: (dw: number, dh: number): Promise<void> =>
    ipcRenderer.invoke("overlay:resize-by", dw, dh),
  parseResume: (fileName: string, bytes: Uint8Array): Promise<string> =>
    ipcRenderer.invoke("resume:parse", fileName, bytes),
  captureScreenshot: (): Promise<string> => ipcRenderer.invoke("screenshot:capture"),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke("app:open-external", url),
  minimize: (): Promise<void> => ipcRenderer.invoke("overlay:minimize"),
  close: (): Promise<void> => ipcRenderer.invoke("overlay:close"),
  onToggleMicShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:toggle-mic", handler);
    return () => ipcRenderer.removeListener("shortcut:toggle-mic", handler);
  },
  onAnswerShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:answer-question", handler);
    return () => ipcRenderer.removeListener("shortcut:answer-question", handler);
  },
  onTakeScreenshotShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:take-screenshot", handler);
    return () => ipcRenderer.removeListener("shortcut:take-screenshot", handler);
  },
  onToggleCaptureShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:toggle-capture", handler);
    return () => ipcRenderer.removeListener("shortcut:toggle-capture", handler);
  },
  onTogglePauseShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:toggle-pause", handler);
    return () => ipcRenderer.removeListener("shortcut:toggle-pause", handler);
  },
  onClearShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:clear", handler);
    return () => ipcRenderer.removeListener("shortcut:clear", handler);
  },
  onToggleSettingsShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:toggle-settings", handler);
    return () => ipcRenderer.removeListener("shortcut:toggle-settings", handler);
  },
  onToggleThemeShortcut: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("shortcut:toggle-theme", handler);
    return () => ipcRenderer.removeListener("shortcut:toggle-theme", handler);
  },
  onOpacityChanged: (cb: (opacity: number) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, opacity: number) => cb(opacity);
    ipcRenderer.on("overlay:opacity-changed", handler);
    return () => ipcRenderer.removeListener("overlay:opacity-changed", handler);
  },
  onClickThroughChanged: (cb: (enabled: boolean) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, enabled: boolean) => cb(enabled);
    ipcRenderer.on("overlay:click-through-changed", handler);
    return () => ipcRenderer.removeListener("overlay:click-through-changed", handler);
  },
});
