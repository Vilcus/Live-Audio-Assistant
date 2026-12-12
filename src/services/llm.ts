import type { AppSettings } from "../types";

export const PROVIDER_MODELS: Record<AppSettings["llmProvider"], string[]> = {
  openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1", "o4-mini", "o3-mini"],
  anthropic: [
    "claude-sonnet-4-20250514",
    "claude-3-7-sonnet-latest",
    "claude-3-5-sonnet-latest",
    "claude-3-5-haiku-latest",
  ],
  gemini: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
};

export async function fetchAvailableModels(
  provider: AppSettings["llmProvider"],
  apiKey: string
): Promise<string[]> {
  const key = apiKey.trim();
  if (!key) throw new Error("Enter an API key first to fetch available models.");

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `OpenAI HTTP ${res.status}`);
    const ids: string[] = (data?.data ?? [])
      .map((m: { id?: string }) => m.id || "")
      .filter((id: string) => /^(gpt-|o[134]-|chatgpt-)/.test(id))
      .sort();
    return ids.length > 0 ? ids : PROVIDER_MODELS.openai;
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/models", {
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Anthropic HTTP ${res.status}`);
    const ids: string[] = (data?.data ?? [])
      .map((m: { id?: string }) => m.id || "")
      .filter(Boolean);
    return ids.length > 0 ? ids : PROVIDER_MODELS.anthropic;
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
  const ids: string[] = (data?.models ?? [])
    .filter((m: { supportedGenerationMethods?: string[] }) =>
      m.supportedGenerationMethods?.includes("generateContent")
    )
    .map((m: { name?: string }) => (m.name || "").replace(/^models\//, ""))
    .filter(Boolean);
  return ids.length > 0 ? ids : PROVIDER_MODELS.gemini;
}

function buildSystemInstruction(settings: AppSettings): string {
  const parts: string[] = [
    settings.systemPrompt.trim() ||
      "You are a concise real-time meeting & technical assistant.",
    "Formatting rules:\n- Respond in clean, concise bullet points.\n- Keep explanations direct and scannable.\n- Put any code output inside fenced markdown code blocks (```language\\n...\\n```) separated from prose.",
  ];

  if (settings.jobRole.trim()) {
    parts.push(`Target Job Role: ${settings.jobRole.trim()}`);
  }
  if (settings.technologies.trim()) {
    parts.push(`Key Technologies / Stack: ${settings.technologies.trim()}`);
  }
  if (settings.resumeText.trim()) {
    parts.push(
      `Candidate Resume Context:\n${settings.resumeText.trim().slice(0, 12000)}`
    );
  }

  return parts.join("\n\n");
}

function dataUrlToBase64(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) return { mimeType: match[1], data: match[2] };
  return { mimeType: "image/png", data: dataUrl };
}

export async function generateAssistantReply(
  settings: AppSettings,
  transcriptText: string,
  userQuestion?: string,
  screenshots: string[] = []
): Promise<string> {
  if (!settings.llmApiKey.trim()) {
    throw new Error("Add an LLM API key in Settings first.");
  }

  const systemInstruction = buildSystemInstruction(settings);
  const hasScreenshots = screenshots.length > 0;
  const promptParts: string[] = [];
  if (transcriptText.trim()) {
    promptParts.push(`Live Transcript:\n${transcriptText}`);
  }
  if (userQuestion?.trim()) {
    promptParts.push(`User Request:\n${userQuestion.trim()}`);
  } else if (hasScreenshots) {
    promptParts.push(
      `Analyze the attached ${screenshots.length} screenshot(s) and answer the question or problem shown in clean bullet points.`
    );
  } else {
    promptParts.push(
      "Answer the latest question or summarize the key points in clean bullet points."
    );
  }
  const prompt = promptParts.join("\n\n");

  if (settings.llmProvider === "openai") {
    const userContent = hasScreenshots
      ? [
          { type: "text", text: prompt },
          ...screenshots.map((url) => ({
            type: "image_url",
            image_url: { url },
          })),
        ]
      : prompt;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.llmApiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.llmModel || "gpt-4o-mini",
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: userContent },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `OpenAI HTTP ${res.status}`);
    return data?.choices?.[0]?.message?.content?.trim() || "(Empty response)";
  }

  if (settings.llmProvider === "anthropic") {
    const userContent = hasScreenshots
      ? [
          ...screenshots.map((url) => {
            const { mimeType, data } = dataUrlToBase64(url);
            return {
              type: "image",
              source: { type: "base64", media_type: mimeType, data },
            };
          }),
          { type: "text", text: prompt },
        ]
      : prompt;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": settings.llmApiKey.trim(),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: settings.llmModel || "claude-3-5-sonnet-latest",
        max_tokens: 1024,
        system: systemInstruction,
        messages: [{ role: "user", content: userContent }],
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Anthropic HTTP ${res.status}`);
    return data?.content?.[0]?.text?.trim() || "(Empty response)";
  }

  const model = settings.llmModel || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(settings.llmApiKey.trim())}`;
  const parts = [
    { text: prompt },
    ...screenshots.map((s) => {
      const { mimeType, data } = dataUrlToBase64(s);
      return { inlineData: { mimeType, data } };
    }),
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
  return (
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || "")
      .join("")
      .trim() || "(Empty response)"
  );
}
