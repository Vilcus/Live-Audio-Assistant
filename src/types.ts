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

export interface TranscriptEntry {
  id: string;
  text: string;
  timestamp: string;
  source: "system" | "mixed";
}

declare global {
  interface Window {
    assistantAPI: {
      getSettings: () => Promise<AppSettings>;
      saveSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
      setClickThrough: (enabled: boolean) => Promise<boolean>;
      resizeBy: (dw: number, dh: number) => Promise<void>;
      parseResume: (fileName: string, bytes: Uint8Array) => Promise<string>;
      captureScreenshot: () => Promise<string>;
      openExternal: (url: string) => Promise<void>;
      minimize: () => Promise<void>;
      close: () => Promise<void>;
      onToggleMicShortcut: (cb: () => void) => () => void;
      onAnswerShortcut: (cb: () => void) => () => void;
      onTakeScreenshotShortcut: (cb: () => void) => () => void;
      onToggleCaptureShortcut: (cb: () => void) => () => void;
      onTogglePauseShortcut: (cb: () => void) => () => void;
      onClearShortcut: (cb: () => void) => () => void;
      onToggleSettingsShortcut: (cb: () => void) => () => void;
      onToggleThemeShortcut: (cb: () => void) => () => void;
      onOpacityChanged: (cb: (opacity: number) => void) => () => void;
      onClickThroughChanged: (cb: (enabled: boolean) => void) => () => void;
    };
  }
}
