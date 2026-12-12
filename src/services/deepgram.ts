export interface DeepgramCallbacks {
  onOpen: () => void;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (err: string) => void;
  onClose: () => void;
}

export class DeepgramStreamClient {
  private ws: WebSocket | null = null;
  private keepAliveTimer: number | null = null;

  connect(
    apiKey: string,
    language: string,
    callbacks: DeepgramCallbacks
  ): void {
    const params = new URLSearchParams({
      model: "nova-3",
      encoding: "linear16",
      sample_rate: "16000",
      channels: "1",
      interim_results: "true",
      smart_format: "true",
      punctuate: "true",
      endpointing: "300",
      language: language || "en",
    });

    const url = `wss://api.deepgram.com/v1/listen?${params.toString()}`;
    const ws = new WebSocket(url, ["token", apiKey.trim()]);
    this.ws = ws;

    ws.onopen = () => {
      this.keepAliveTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "KeepAlive" }));
        }
      }, 8000);
      callbacks.onOpen();
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string);
        const transcript: string | undefined =
          data?.channel?.alternatives?.[0]?.transcript;
        if (!transcript || !transcript.trim()) return;
        if (data.is_final) {
          callbacks.onFinal(transcript.trim());
        } else {
          callbacks.onInterim(transcript.trim());
        }
      } catch {
        // Ignore non-JSON control messages
      }
    };

    ws.onerror = () => {
      callbacks.onError("Deepgram WebSocket error. Check your API key and network.");
    };

    ws.onclose = () => {
      this.clearKeepAlive();
      callbacks.onClose();
    };
  }

  sendPcm16(pcm: Int16Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(pcm.buffer);
    }
  }

  close(): void {
    this.clearKeepAlive();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: "CloseStream" }));
        }
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }
}
