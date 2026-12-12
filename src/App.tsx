import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Mic,
  MicOff,
  Moon,
  MousePointerClick,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Minus,
  Upload,
  X,
} from "lucide-react";
import { AnswerRenderer } from "./components/AnswerRenderer";
import { useAudioPipeline } from "./hooks/useAudioPipeline";
import {
  PROVIDER_MODELS,
  fetchAvailableModels,
  generateAssistantReply,
} from "./services/llm";
import type { AppSettings, HotkeyAction, HotkeyMap } from "./types";

const DEFAULT_HOTKEYS: HotkeyMap = {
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

const HOTKEY_LABELS: Record<HotkeyAction, string> = {
  toggleOverlay: "Show / Hide Overlay",
  toggleCapture: "Start / Stop Capture",
  togglePause: "Pause / Resume Capture",
  toggleMic: "Toggle Microphone",
  answerQuestion: "Answer Latest Question",
  takeScreenshot: "Capture Screenshot",
  clearAll: "Clear Transcript & Reply",
  toggleClickThrough: "Toggle Click-Through",
  toggleSettings: "Open / Close Settings",
  moveUp: "Move Window Up",
  moveDown: "Move Window Down",
  moveLeft: "Move Window Left",
  moveRight: "Move Window Right",
  resizeWider: "Resize Wider",
  resizeNarrower: "Resize Narrower",
  resizeTaller: "Resize Taller",
  resizeShorter: "Resize Shorter",
  opacityUp: "Increase Opacity",
  opacityDown: "Decrease Opacity",
  toggleTheme: "Toggle Light / Dark Mode",
  quitApp: "Quit App",
};

function eventToAccelerator(e: React.KeyboardEvent): string | null {
  if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("CommandOrControl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (parts.length === 0) return null;

  const keyMap: Record<string, string> = {
    " ": "Space",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    "+": "=",
  };
  const key = keyMap[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  parts.push(key);
  return parts.join("+");
}

function formatAccelerator(accel: string): string {
  return accel.replace("CommandOrControl", "Ctrl");
}

const DEFAULT_UI_SETTINGS: AppSettings = {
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

export function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_UI_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [clickThrough, setClickThrough] = useState(false);
  const [customQuestion, setCustomQuestion] = useState("");
  const [aiReply, setAiReply] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [providerModels, setProviderModels] = useState<
    Record<AppSettings["llmProvider"], string[]>
  >({ ...PROVIDER_MODELS });
  const [screenshots, setScreenshots] = useState<
    Array<{ id: string; dataUrl: string; capturedAt: string }>
  >([]);
  const [recordingHotkey, setRecordingHotkey] = useState<HotkeyAction | null>(null);

  const audio = useAudioPipeline();
  const askAiRef = useRef<() => void>(() => {});
  const screenshotRef = useRef<() => void>(() => {});
  const toggleCaptureRef = useRef<() => void>(() => {});
  const togglePauseRef = useRef<() => void>(() => {});
  const toggleThemeRef = useRef<() => void>(() => {});
  const clearAllRef = useRef<() => void>(() => {});

  useEffect(() => {
    window.assistantAPI.getSettings().then(setSettings).catch(() => {});
    const unsubs = [
      window.assistantAPI.onToggleMicShortcut(() => audio.toggleMic()),
      window.assistantAPI.onAnswerShortcut(() => askAiRef.current()),
      window.assistantAPI.onTakeScreenshotShortcut(() => screenshotRef.current()),
      window.assistantAPI.onToggleCaptureShortcut(() => toggleCaptureRef.current()),
      window.assistantAPI.onTogglePauseShortcut(() => togglePauseRef.current()),
      window.assistantAPI.onClearShortcut(() => clearAllRef.current()),
      window.assistantAPI.onToggleSettingsShortcut(() => setShowSettings((v) => !v)),
      window.assistantAPI.onToggleThemeShortcut(() => toggleThemeRef.current()),
      window.assistantAPI.onOpacityChanged((opacity) =>
        setSettings((prev) => ({ ...prev, opacity }))
      ),
      window.assistantAPI.onClickThroughChanged((enabled) => setClickThrough(enabled)),
    ];
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSettings(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      unsubs.forEach((fn) => fn());
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [audio.toggleMic]);

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    const updated = await window.assistantAPI.saveSettings(patch);
    setSettings(updated);
  };

  const handleToggleClickThrough = async () => {
    const next = await window.assistantAPI.setClickThrough(!clickThrough);
    setClickThrough(next);
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setAiError(null);
      const buffer = await file.arrayBuffer();
      const text = await window.assistantAPI.parseResume(
        file.name,
        new Uint8Array(buffer)
      );
      await handleSaveSettings({
        resumeName: file.name,
        resumeText: text.slice(0, 20000),
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = "";
    }
  };

  const handleTakeScreenshot = async () => {
    try {
      setAiError(null);
      const dataUrl = await window.assistantAPI.captureScreenshot();
      setScreenshots((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          capturedAt: new Date().toLocaleTimeString(),
        },
      ]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAskAI = async () => {
    const combined = [
      ...audio.transcripts.map((t) => `[${t.timestamp}] ${t.text}`),
      audio.interimText ? `[Live] ${audio.interimText}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    if (!combined && !customQuestion.trim() && screenshots.length === 0) {
      setAiError("No transcript, screenshot, or prompt to send yet.");
      return;
    }

    setAiLoading(true);
    setAiError(null);
    try {
      const reply = await generateAssistantReply(
        settings,
        combined,
        customQuestion,
        screenshots.map((s) => s.dataUrl)
      );
      setAiReply(reply);
      setCustomQuestion("");
      setScreenshots([]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
    }
  };

  askAiRef.current = handleAskAI;
  screenshotRef.current = handleTakeScreenshot;
  toggleCaptureRef.current = () => {
    if (audio.isRecording) audio.stop();
    else audio.start(settings.deepgramApiKey, settings.primaryLanguage);
  };
  togglePauseRef.current = () => audio.togglePause();
  toggleThemeRef.current = () => {
    const next = settings.theme === "light" ? "dark" : "light";
    handleSaveSettings({ theme: next });
  };
  clearAllRef.current = () => {
    audio.clearTranscripts();
    setScreenshots([]);
    setAiReply("");
    setAiError(null);
  };

  return (
    <div className={`overlay-shell ${settings.theme === "light" ? "light" : ""}`}>
      <header className="titlebar">
        <div className="titlebar-left">
          <span className={`status-dot ${audio.isRecording && !audio.isPaused ? "live" : ""}`} />
          <span className="title">Live Audio Assistant</span>
          <span className="badge">{audio.status}</span>
        </div>
        <div className="titlebar-actions">
          <button
            className="icon-btn"
            onClick={() =>
              handleSaveSettings({ theme: settings.theme === "light" ? "dark" : "light" })
            }
            title="Toggle Light / Dark Mode (Ctrl+Shift+T)"
          >
            {settings.theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            className={`icon-btn ${clickThrough ? "active" : ""}`}
            onClick={handleToggleClickThrough}
            title="Toggle Click-Through (Ctrl+Shift+I)"
          >
            <MousePointerClick size={14} />
          </button>
          <button
            className={`icon-btn ${showSettings ? "active" : ""}`}
            onClick={() => setShowSettings((v) => !v)}
            title="Settings"
          >
            <Settings size={14} />
          </button>
          <button className="icon-btn" onClick={() => window.assistantAPI.minimize()} title="Minimize">
            <Minus size={14} />
          </button>
        </div>
      </header>

      <div className="controls">
        {!audio.isRecording ? (
          <button
            className="btn primary"
            onClick={() => audio.start(settings.deepgramApiKey, settings.primaryLanguage)}
          >
            <Play size={14} /> Start Capture
          </button>
        ) : (
          <>
            <button className="btn" onClick={audio.togglePause}>
              {audio.isPaused ? <Play size={14} /> : <Pause size={14} />}
              {audio.isPaused ? "Resume" : "Pause"}
            </button>
            <button className="btn danger" onClick={audio.stop}>
              <Square size={14} /> Stop
            </button>
          </>
        )}

        <button
          className={`btn ${audio.micEnabled ? "accent" : ""}`}
          onClick={audio.toggleMic}
          title="Toggle Microphone (Ctrl+Shift+Y)"
        >
          {audio.micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
          {audio.micEnabled ? "Mic On" : "Mic Off"}
        </button>

        <button
          className="btn"
          onClick={handleTakeScreenshot}
          title="Capture Screen with App Visible (Ctrl+Shift+S)"
        >
          <Camera size={14} />
          {screenshots.length > 0 ? `Snap (${screenshots.length})` : "Snap"}
        </button>

        <button className="btn" onClick={() => clearAllRef.current()} title="Clear All">
          <Trash2 size={14} />
        </button>
      </div>

      {(audio.error || aiError) && (
        <div className="error-banner">{audio.error || aiError}</div>
      )}

      {showSettings ? (
        <section className="panel settings-panel">
          <label>
            Deepgram API Key (STT)
            <input
              type="password"
              value={settings.deepgramApiKey}
              placeholder="dg_..."
              onChange={(e) => handleSaveSettings({ deepgramApiKey: e.target.value })}
            />
          </label>
          <label>
            STT Language
            <input
              type="text"
              value={settings.primaryLanguage}
              placeholder="en"
              onChange={(e) => handleSaveSettings({ primaryLanguage: e.target.value })}
            />
          </label>
          <label>
            LLM Provider
            <select
              value={settings.llmProvider}
              onChange={(e) => {
                const nextProvider = e.target.value as AppSettings["llmProvider"];
                const defaults = providerModels[nextProvider] || PROVIDER_MODELS[nextProvider];
                setCustomModelMode(false);
                handleSaveSettings({
                  llmProvider: nextProvider,
                  llmModel: defaults[0] || "",
                });
              }}
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "#d1d5db" }}>LLM Model</span>
              <button
                type="button"
                className="btn small"
                disabled={modelsLoading}
                title="Fetch available models from selected provider API"
                onClick={async () => {
                  setModelsLoading(true);
                  setAiError(null);
                  try {
                    const list = await fetchAvailableModels(
                      settings.llmProvider,
                      settings.llmApiKey
                    );
                    setProviderModels((prev) => ({
                      ...prev,
                      [settings.llmProvider]: list,
                    }));
                    if (!list.includes(settings.llmModel)) {
                      handleSaveSettings({ llmModel: list[0] });
                    }
                  } catch (err) {
                    setAiError(err instanceof Error ? err.message : String(err));
                  } finally {
                    setModelsLoading(false);
                  }
                }}
              >
                <RefreshCw size={11} /> {modelsLoading ? "Fetching..." : "Fetch Models"}
              </button>
            </div>
            <select
              value={
                customModelMode ||
                !(providerModels[settings.llmProvider] || []).includes(settings.llmModel)
                  ? "__custom__"
                  : settings.llmModel
              }
              onChange={(e) => {
                if (e.target.value === "__custom__") {
                  setCustomModelMode(true);
                } else {
                  setCustomModelMode(false);
                  handleSaveSettings({ llmModel: e.target.value });
                }
              }}
            >
              {(providerModels[settings.llmProvider] || []).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="__custom__">Custom model ID...</option>
            </select>
            {(customModelMode ||
              !(providerModels[settings.llmProvider] || []).includes(settings.llmModel)) && (
              <input
                type="text"
                value={settings.llmModel}
                placeholder="Enter custom model ID"
                onChange={(e) => handleSaveSettings({ llmModel: e.target.value })}
              />
            )}
          </div>
          <label>
            LLM API Key
            <input
              type="password"
              value={settings.llmApiKey}
              placeholder="sk-... / AIza..."
              onChange={(e) => handleSaveSettings({ llmApiKey: e.target.value })}
            />
          </label>
          <label>
            Overlay Opacity ({Math.round(settings.opacity * 100)}%)
            <input
              type="range"
              min={0.35}
              max={1}
              step={0.05}
              value={settings.opacity}
              onChange={(e) => handleSaveSettings({ opacity: parseFloat(e.target.value) })}
            />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={settings.theme === "light"}
              onChange={(e) =>
                handleSaveSettings({ theme: e.target.checked ? "light" : "dark" })
              }
            />
            Light Mode
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={settings.hideFromTaskbar}
              onChange={(e) => handleSaveSettings({ hideFromTaskbar: e.target.checked })}
            />
            Hide from Taskbar
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={settings.hideFromScreenShare}
              onChange={(e) => handleSaveSettings({ hideFromScreenShare: e.target.checked })}
            />
            Hide from Screen Share (Entire Screen &amp; App Share)
          </label>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "#9ca3af" }}>
              CUSTOMIZE HOTKEYS (Click &amp; press combo)
            </span>
            <button
              type="button"
              className="btn small"
              onClick={() => handleSaveSettings({ hotkeys: { ...DEFAULT_HOTKEYS } })}
            >
              Reset Defaults
            </button>
          </div>
          {(Object.keys(HOTKEY_LABELS) as HotkeyAction[]).map((action) => (
            <div
              key={action}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}
            >
              <span style={{ fontSize: 12, color: "#d1d5db" }}>{HOTKEY_LABELS[action]}</span>
              <button
                type="button"
                className={`btn small ${recordingHotkey === action ? "primary" : ""}`}
                onClick={() => setRecordingHotkey(action)}
                onKeyDown={(e) => {
                  if (recordingHotkey !== action) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key === "Escape") {
                    setRecordingHotkey(null);
                    return;
                  }
                  const accel = eventToAccelerator(e);
                  if (accel) {
                    handleSaveSettings({
                      hotkeys: { ...settings.hotkeys, [action]: accel },
                    });
                    setRecordingHotkey(null);
                  }
                }}
                onBlur={() => recordingHotkey === action && setRecordingHotkey(null)}
              >
                {recordingHotkey === action
                  ? "Press keys..."
                  : formatAccelerator(settings.hotkeys?.[action] ?? DEFAULT_HOTKEYS[action])}
              </button>
            </div>
          ))}
          <label>
            Job Role (Target Position)
            <input
              type="text"
              value={settings.jobRole}
              placeholder="e.g. Senior Backend Engineer"
              onChange={(e) => handleSaveSettings({ jobRole: e.target.value })}
            />
          </label>
          <label>
            Technologies / Stack
            <input
              type="text"
              value={settings.technologies}
              placeholder="e.g. TypeScript, Node.js, PostgreSQL, AWS"
              onChange={(e) => handleSaveSettings({ technologies: e.target.value })}
            />
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "#d1d5db" }}>
                Resume {settings.resumeName ? `(${settings.resumeName})` : "(PDF / DOCX / TXT)"}
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <label className="btn small" style={{ flexDirection: "row", cursor: "pointer" }}>
                  <Upload size={12} /> Upload PDF / DOCX
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    style={{ display: "none" }}
                    onChange={handleResumeUpload}
                  />
                </label>
                {settings.resumeText && (
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => handleSaveSettings({ resumeName: "", resumeText: "" })}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={4}
              value={settings.resumeText}
              placeholder="Upload a .pdf or .docx resume or paste your resume summary here..."
              onChange={(e) => handleSaveSettings({ resumeText: e.target.value })}
            />
          </div>
          <label>
            System Prompt
            <textarea
              rows={3}
              value={settings.systemPrompt}
              onChange={(e) => handleSaveSettings({ systemPrompt: e.target.value })}
            />
          </label>
        </section>
      ) : (
        <main className="workspace">
          <section className="panel transcript-panel">
            <div className="panel-header">Live Transcript</div>
            <div className="scroll-box">
              {audio.transcripts.length === 0 && !audio.interimText && (
                <div className="empty">
                  Click <strong>Start Capture</strong> or press <code>Ctrl+Shift+R</code> to stream
                  system audio to Deepgram Nova-3.
                  <br />
                  <code>Ctrl+Shift+Space</code> show/hide • <code>Ctrl+Shift+A</code> answer •{" "}
                  <code>Ctrl+Shift+P</code> pause • <code>Ctrl+Shift+Y</code> mic •{" "}
                  <code>Ctrl+Shift+C</code> clear • <code>Ctrl+Shift+I</code> click-through •{" "}
                  <code>Ctrl+Shift+,</code> settings • <code>Ctrl+Shift+Arrows</code> move •{" "}
                  <code>Ctrl+Alt+Arrows</code> resize • <code>Ctrl+Shift++/-</code> opacity •{" "}
                  <code>Ctrl+Shift+Q</code> quit.
                </div>
              )}
              {audio.transcripts.map((entry) => (
                <div key={entry.id} className="transcript-line">
                  <span className="ts">{entry.timestamp}</span>
                  <span>{entry.text}</span>
                </div>
              ))}
              {audio.interimText && (
                <div className="transcript-line interim">{audio.interimText}</div>
              )}
            </div>
          </section>

          <section className="panel ai-panel">
            <div className="panel-header">
              <span>AI Assistant</span>
              <button className="btn primary small" onClick={handleAskAI} disabled={aiLoading}>
                <Sparkles size={13} />{" "}
                {aiLoading
                  ? "Thinking..."
                  : screenshots.length > 0
                  ? `Answer (${screenshots.length} snap${screenshots.length > 1 ? "s" : ""})`
                  : "Answer Latest"}
              </button>
            </div>
            {screenshots.length > 0 && (
              <div className="screenshots-bar">
                {screenshots.map((shot, idx) => (
                  <div key={shot.id} className="shot-thumb" title={`Captured at ${shot.capturedAt}`}>
                    <img src={shot.dataUrl} alt={`Screenshot ${idx + 1}`} />
                    <button
                      type="button"
                      className="shot-remove"
                      title="Remove screenshot"
                      onClick={() =>
                        setScreenshots((prev) => prev.filter((s) => s.id !== shot.id))
                      }
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="prompt-row">
              <input
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAskAI()}
                placeholder="Optional follow-up question..."
              />
            </div>
            <div className="scroll-box ai-reply">
              {aiReply ? (
                <AnswerRenderer text={aiReply} />
              ) : (
                <span className="empty">AI response will appear here.</span>
              )}
            </div>
          </section>
        </main>
      )}
      <footer className="credits-footer">
        <span>Made with ♥ by Vilcus</span>
        {showSettings && (
          <>
            <span>•</span>
            <button
              type="button"
              className="credits-link"
              onClick={() => window.assistantAPI.openExternal("https://github.com/Vilcus")}
            >
              github.com/Vilcus
            </button>
          </>
        )}
      </footer>
      <div
        className="resize-handle"
        title="Drag to resize"
        onPointerDown={(e) => {
          e.preventDefault();
          let lastX = e.screenX;
          let lastY = e.screenY;
          const onMove = (ev: PointerEvent) => {
            const dw = ev.screenX - lastX;
            const dh = ev.screenY - lastY;
            if (dw !== 0 || dh !== 0) {
              lastX = ev.screenX;
              lastY = ev.screenY;
              window.assistantAPI.resizeBy(dw, dh);
            }
          };
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
      />
    </div>
  );
}
