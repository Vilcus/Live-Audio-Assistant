import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, screen, session, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { extractResumeText } from "./resumeParser";

export type HotkeyAction =
  | "toggleOverlay"
  | "toggleCapture"
  | "togglePause"
  | "toggleMic"
  | "answerQuestion"
  | "takeScreenshot"
  | "clearAll"
  | "toggleClickThrough"
  | "toggleSettings"
  | "moveUp"
  | "moveDown"
  | "moveLeft"
  | "moveRight"
  | "resizeWider"
  | "resizeNarrower"
  | "resizeTaller"
  | "resizeShorter"
  | "opacityUp"
  | "opacityDown"
  | "toggleTheme"
  | "quitApp";

export type HotkeyMap = Record<HotkeyAction, string>;

export const DEFAULT_HOTKEYS: HotkeyMap = {
  toggleOverlay: "CommandOrControl+Shift+Space",
  toggleCapture: "CommandOrControl+Shift+R",
  togglePause: "CommandOrControl+Shift+P",
  toggleMic: "CommandOrControl+Shift+Y",
  answerQuestion: "CommandOrControl+Shift+A",
  takeScreenshot: "CommandOrControl+Shift+S",
  clearAll: "CommandOrControl+Shift+C",
  toggleClickThrough: "CommandOrControl+Shift+I",
  toggleSettings: "CommandOrControl+Shift+,",
  moveUp: "CommandOrControl+Shift+Up",
  moveDown: "CommandOrControl+Shift+Down",
  moveLeft: "CommandOrControl+Shift+Left",
  moveRight: "CommandOrControl+Shift+Right",
  resizeWider: "CommandOrControl+Alt+Right",
  resizeNarrower: "CommandOrControl+Alt+Left",
  resizeTaller: "CommandOrControl+Alt+Down",
  resizeShorter: "CommandOrControl+Alt+Up",
  opacityUp: "CommandOrControl+Shift+=",
  opacityDown: "CommandOrControl+Shift+-",
  toggleTheme: "CommandOrControl+Shift+T",
  quitApp: "CommandOrControl+Shift+Q",
};

export interface AppSettings {
  deepgramApiKey: string;
  llmProvider: "openai" | "anthropic" | "gemini";
  llmApiKey: string;
  llmModel: string;
  primaryLanguage: string;
  secondaryLanguage: string;
  jobRole: string;
  technologies: string;
  resumeName: string;
  resumeText: string;
  systemPrompt: string;
  opacity: number;
  theme: "dark" | "light";
  hideFromTaskbar: boolean;
  hideFromScreenShare: boolean;
  hotkeys: HotkeyMap;
}

const DEFAULT_SETTINGS: AppSettings = {
  deepgramApiKey: "",
  llmProvider: "openai",
  llmApiKey: "",
  llmModel: "gpt-4o-mini",
  primaryLanguage: "en",
  secondaryLanguage: "",
  jobRole: "",
  technologies: "",
  resumeName: "",
  resumeText: "",
  systemPrompt:
    "You are a concise real-time meeting & technical assistant. Always structure your response in clean, easy-to-scan bullet points. Whenever you include code, put it in a fenced markdown code block (```language ... ```) separate from the bullet points.",
  opacity: 0.94,
  theme: "dark",
  hideFromTaskbar: true,
  hideFromScreenShare: true,
  hotkeys: { ...DEFAULT_HOTKEYS },
};

let mainWindow: BrowserWindow | null = null;
let clickThrough = false;

app.setName("Local Host Security");

function settingsFilePath(): string {
  return path.join(app.getPath("userData"), "settings.json");
}

function loadSettings(): AppSettings {
  try {
    const raw = fs.readFileSync(settingsFilePath(), "utf8");
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      hotkeys: { ...DEFAULT_HOTKEYS, ...(parsed.hotkeys || {}) },
    };
  } catch {
    return { ...DEFAULT_SETTINGS, hotkeys: { ...DEFAULT_HOTKEYS } };
  }
}

function saveSettings(next: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  const merged: AppSettings = {
    ...current,
    ...next,
    hotkeys: next.hotkeys ? { ...current.hotkeys, ...next.hotkeys } : current.hotkeys,
  };
  fs.mkdirSync(path.dirname(settingsFilePath()), { recursive: true });
  fs.writeFileSync(settingsFilePath(), JSON.stringify(merged, null, 2), "utf8");
  return merged;
}

function createWindow() {
  const settings = loadSettings();

  mainWindow = new BrowserWindow({
    title: "Local Host Security",
    icon: path.join(__dirname, "../build/icon.ico"),
    width: 520,
    height: 640,
    minWidth: 380,
    minHeight: 420,
    resizable: true,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    type: process.platform === "win32" && settings.hideFromScreenShare ? "toolbar" : undefined,
    skipTaskbar: settings.hideFromTaskbar,
    opacity: settings.opacity,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Exclude window from screen capture / entire-screen sharing (WDA_EXCLUDEFROMCAPTURE on Windows)
  mainWindow.setContentProtection(settings.hideFromScreenShare);

  // Enable system audio loopback capture via getDisplayMedia on Windows
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    const sources = await desktopCapturer.getSources({ types: ["screen"] });
    if (sources.length > 0) {
      callback({ video: sources[0], audio: "loopback" });
    } else {
      callback({});
    }
  });

  if (process.env.VITE_DEV_SERVER_URL || !app.isPackaged) {
    const devUrl = process.env.VITE_DEV_SERVER_URL ?? "http://localhost:5173";
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow?.loadFile(path.join(__dirname, "../dist/index.html"));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

function registerAllShortcuts(hotkeys: HotkeyMap) {
  globalShortcut.unregisterAll();

  const tryReg = (accel: string | undefined, handler: () => void) => {
    if (!accel || !accel.trim()) return;
    try {
      globalShortcut.register(accel.trim(), handler);
    } catch {
      // Ignore invalid or conflicting accelerator strings
    }
  };

  const moveBy = (dx: number, dy: number) => {
    if (!mainWindow) return;
    const [x, y] = mainWindow.getPosition();
    mainWindow.setPosition(x + dx, y + dy);
  };

  const resizeBy = (dw: number, dh: number) => {
    if (!mainWindow) return;
    const [w, h] = mainWindow.getSize();
    mainWindow.setSize(Math.max(380, w + dw), Math.max(420, h + dh));
  };

  const adjustOpacity = (delta: number) => {
    if (!mainWindow) return;
    const current = loadSettings().opacity;
    const next = Math.min(1, Math.max(0.35, Math.round((current + delta) * 20) / 20));
    saveSettings({ opacity: next });
    mainWindow.setOpacity(next);
    mainWindow.webContents.send("overlay:opacity-changed", next);
  };

  tryReg(hotkeys.toggleOverlay, () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) mainWindow.hide();
    else mainWindow.show();
  });
  tryReg(hotkeys.toggleCapture, () => mainWindow?.webContents.send("shortcut:toggle-capture"));
  tryReg(hotkeys.togglePause, () => mainWindow?.webContents.send("shortcut:toggle-pause"));
  tryReg(hotkeys.toggleMic, () => mainWindow?.webContents.send("shortcut:toggle-mic"));
  tryReg(hotkeys.answerQuestion, () => mainWindow?.webContents.send("shortcut:answer-question"));
  tryReg(hotkeys.takeScreenshot, () => mainWindow?.webContents.send("shortcut:take-screenshot"));
  tryReg(hotkeys.clearAll, () => mainWindow?.webContents.send("shortcut:clear"));
  tryReg(hotkeys.toggleClickThrough, () => {
    if (!mainWindow) return;
    clickThrough = !clickThrough;
    mainWindow.setIgnoreMouseEvents(clickThrough, { forward: true });
    mainWindow.webContents.send("overlay:click-through-changed", clickThrough);
  });
  tryReg(hotkeys.toggleSettings, () => mainWindow?.webContents.send("shortcut:toggle-settings"));
  tryReg(hotkeys.moveUp, () => moveBy(0, -40));
  tryReg(hotkeys.moveDown, () => moveBy(0, 40));
  tryReg(hotkeys.moveLeft, () => moveBy(-40, 0));
  tryReg(hotkeys.moveRight, () => moveBy(40, 0));
  tryReg(hotkeys.resizeWider, () => resizeBy(40, 0));
  tryReg(hotkeys.resizeNarrower, () => resizeBy(-40, 0));
  tryReg(hotkeys.resizeTaller, () => resizeBy(0, 40));
  tryReg(hotkeys.resizeShorter, () => resizeBy(0, -40));
  tryReg(hotkeys.opacityUp, () => adjustOpacity(0.05));
  tryReg(hotkeys.opacityDown, () => adjustOpacity(-0.05));
  tryReg(hotkeys.toggleTheme, () => mainWindow?.webContents.send("shortcut:toggle-theme"));
  tryReg(hotkeys.quitApp, () => app.quit());
}

app.whenReady().then(() => {
  createWindow();
  registerAllShortcuts(loadSettings().hotkeys);

  ipcMain.handle("settings:get", () => loadSettings());
  ipcMain.handle("settings:save", (_e, patch: Partial<AppSettings>) => {
    const updated = saveSettings(patch);
    if (typeof patch.opacity === "number" && mainWindow) {
      mainWindow.setOpacity(Math.min(1, Math.max(0.35, patch.opacity)));
    }
    if (typeof patch.hideFromTaskbar === "boolean" && mainWindow) {
      mainWindow.setSkipTaskbar(patch.hideFromTaskbar);
    }
    if (typeof patch.hideFromScreenShare === "boolean" && mainWindow) {
      mainWindow.setContentProtection(patch.hideFromScreenShare);
    }
    if (patch.hotkeys) {
      registerAllShortcuts(updated.hotkeys);
    }
    return updated;
  });

  ipcMain.handle("overlay:set-click-through", (_e, enabled: boolean) => {
    clickThrough = enabled;
    mainWindow?.setIgnoreMouseEvents(enabled, { forward: true });
    return clickThrough;
  });

  ipcMain.handle("overlay:resize-by", (_e, dw: number, dh: number) => {
    if (!mainWindow) return;
    const [w, h] = mainWindow.getSize();
    mainWindow.setSize(Math.max(380, Math.round(w + dw)), Math.max(420, Math.round(h + dh)));
  });

  ipcMain.handle("resume:parse", (_e, fileName: string, bytes: Uint8Array) => {
    return extractResumeText(fileName, bytes);
  });

  ipcMain.handle("screenshot:capture", async () => {
    const display = screen.getPrimaryDisplay();
    const { width, height } = display.size;
    const scale = display.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: {
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      },
    });
    if (sources.length === 0) {
      throw new Error("No screen source available for screenshot capture.");
    }
    return sources[0].thumbnail.toDataURL();
  });

  ipcMain.handle("app:open-external", (_e, url: string) => {
    if (url.startsWith("https://")) {
      return shell.openExternal(url);
    }
  });

  ipcMain.handle("overlay:minimize", () => mainWindow?.minimize());
  ipcMain.handle("overlay:close", () => app.quit());
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  app.quit();
});
