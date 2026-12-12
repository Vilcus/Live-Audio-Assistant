# Live Audio Assistant

An always-on-top Electron + React + TypeScript desktop overlay for real-time system audio capture, streaming speech-to-text transcription (Deepgram Nova-3), multi-screenshot analysis, and AI responses (OpenAI, Anthropic, Google Gemini) using your own API keys.


## Features

- **System Audio Loopback & Mic Mixing:** Captures Windows system audio via `getDisplayMedia` loopback with optional microphone mixing and instant pause/resume.
- **Streaming Speech-to-Text:** Real-time interim and final transcription via Deepgram Nova-3 WebSocket.
- **Multi-Provider AI & Live Model Discovery:** Supports OpenAI, Anthropic, and Google Gemini with provider-specific model dropdowns and live `/models` fetching.
- **Formatted Answers & Code Blocks:** Structured bullet-point answers with embedded, copyable code blocks.
- **Resume & Role Context:** Upload `.pdf`, `.docx`, `.txt`, or `.md` resumes plus target job role and tech stack in Settings.
- **Multi-Screenshot Queue:** Capture multiple screenshots (`Ctrl+Shift+S`) and send them together to vision-capable models.
- **Screen-Share & Taskbar Privacy:** Hidden from screen capture (`setContentProtection`) and taskbar (`skipTaskbar`), with Dark/Light mode (`Ctrl+Shift+T`) and click-through mode (`Ctrl+Shift+I`).
- **Full Keyboard Control & Customizable Hotkeys:** Every action, window movement, resize, and opacity control can be triggered and remapped in Settings.

---

## Using the Standalone `.exe` (Windows 10 / 11 x64)

No installation, Node.js, or extra runtimes are required.

1. **Download & Run:** Download `LiveAudioAssistant.exe` and double-click it to launch.
   - *First launch note:* Because the `.exe` is unsigned, Windows SmartScreen may show an "Unknown publisher" prompt—click **More info** → **Run anyway**.
2. **Configure API Keys (Settings):**
   - Click the **gear icon** (or press `Ctrl+Shift+,`) to open **Settings**.
   - Enter your **Deepgram API Key** (for live speech-to-text).
   - Select your **LLM Provider** (`OpenAI`, `Anthropic`, or `Google Gemini`), enter your **LLM API Key**, and choose a model (or click **Fetch Models** to load models available to your key).
   - *(Optional)* Add your **Job Role**, **Technologies / Stack**, and upload your **Resume** (`.pdf`, `.docx`, `.txt`, or `.md`).
3. **Start Capturing & Asking:**
   - Click **Start Capture** (or press `Ctrl+Shift+R`) to stream system/meeting audio into the live transcript.
   - Press `Ctrl+Shift+Y` to toggle your microphone on or off.
   - Click **Snap** (or press `Ctrl+Shift+S`) to queue one or more screenshots.
   - Click **Answer Latest** (or press `Ctrl+Shift+A`) to get a bulleted AI answer using the live transcript, queued screenshots, and your resume/role context.
  
  ### Where to Get API Keys

- **Deepgram (Required for live Speech-to-Text):** [console.deepgram.com](https://console.deepgram.com/) → Create a project and generate an API key *(new accounts include free starter credits)*.
- **Google Gemini (Free Tier Available):** [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key**.
  - **Free-tier models:** `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-2.5-flash`, and `gemini-2.0-flash` are available on the Google AI Studio free tier (subject to rate limits; note that free-tier prompts may be used by Google to improve its products).
- **OpenAI:** [platform.openai.com/api-keys](https://platform.openai.com/api-keys) → **Create new secret key** *(pay-as-you-go API credits required)*.
- **Anthropic (Claude):** [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) → **Create Key** *(pay-as-you-go API credits required)*.

### Default Keyboard Shortcuts (All Customizable in Settings)

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+Shift+Space` | Show / hide overlay |
| `Ctrl+Shift+R` | Start / stop audio capture |
| `Ctrl+Shift+P` | Pause / resume audio capture |
| `Ctrl+Shift+Y` | Toggle microphone |
| `Ctrl+Shift+S` | Capture screenshot (queue multiple) |
| `Ctrl+Shift+A` | Answer latest transcript / screenshots |
| `Ctrl+Shift+C` | Clear transcript, screenshots & reply |
| `Ctrl+Shift+I` | Toggle click-through mode |
| `Ctrl+Shift+T` | Toggle Light / Dark mode |
| `Ctrl+Shift+,` / `Esc` | Open / close Settings |
| `Ctrl+Shift+Arrow Keys` | Move overlay window |
| `Ctrl+Alt+Arrow Keys` | Resize overlay window |
| `Ctrl+Shift+=` / `Ctrl+Shift+-` | Increase / decrease opacity |
| `Ctrl+Shift+Q` | Quit app |

### Where Settings & API Keys Are Saved

All settings (including API keys, resume text, custom hotkeys, and theme) are stored locally on your machine in:

`%APPDATA%\Local Host Security\settings.json`

## Disclaimer

This software is provided **"as is"**, without warranty of any kind, for educational, personal productivity, and accessibility purposes only.

- **Compliance & Consent:** You are solely responsible for complying with all applicable laws, workplace policies, platform terms of service, and two-party/all-party recording consent requirements before capturing audio or screenshots.
- **API Keys & Privacy:** Your API keys and resume data are stored locally on your machine in `%APPDATA%\Local Host Security\settings.json` and sent only to the third-party STT/LLM providers you configure (Deepgram, OpenAI, Anthropic, or Google). You are responsible for any usage charges incurred on your own API keys.
- **No Liability:** The author assumes no responsibility or liability for any misuse, data loss, account suspension, or damages arising from the use of this software.

## Author

Created and maintained by [**Vilcus**](https://github.com/Vilcus).
