import { useCallback, useRef, useState } from "react";
import { DeepgramStreamClient } from "../services/deepgram";
import type { TranscriptEntry } from "../types";

export function useAudioPipeline() {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [status, setStatus] = useState<string>("Idle");
  const [error, setError] = useState<string | null>(null);
  const [interimText, setInterimText] = useState("");
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const pausedRef = useRef(false);
  const micEnabledRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sysStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mixerRef = useRef<GainNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const dgRef = useRef<DeepgramStreamClient | null>(null);

  const floatTo16BitPCM = (input: Float32Array): Int16Array => {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };

  const stop = useCallback(() => {
    dgRef.current?.close();
    dgRef.current = null;

    processorRef.current?.disconnect();
    processorRef.current = null;

    micSourceRef.current?.disconnect();
    micSourceRef.current = null;

    sysStreamRef.current?.getTracks().forEach((t) => t.stop());
    sysStreamRef.current = null;

    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;

    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    mixerRef.current = null;

    pausedRef.current = false;
    setIsRecording(false);
    setIsPaused(false);
    setInterimText("");
    setStatus("Idle");
  }, []);

  const start = useCallback(
    async (deepgramApiKey: string, language: string) => {
      if (!deepgramApiKey.trim()) {
        setError("Add a Deepgram API key in Settings first.");
        return;
      }

      setError(null);
      setStatus("Connecting audio...");

      try {
        const sysStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });

        sysStream.getVideoTracks().forEach((t) => t.stop());
        if (sysStream.getAudioTracks().length === 0) {
          throw new Error("No system audio loopback track was captured.");
        }

        sysStreamRef.current = sysStream;
        const audioCtx = new AudioContext({ sampleRate: 16000 });
        audioCtxRef.current = audioCtx;

        const mixer = audioCtx.createGain();
        mixerRef.current = mixer;

        const sysSource = audioCtx.createMediaStreamSource(sysStream);
        sysSource.connect(mixer);

        if (micEnabledRef.current) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            micStreamRef.current = micStream;
            const micSource = audioCtx.createMediaStreamSource(micStream);
            micSourceRef.current = micSource;
            micSource.connect(mixer);
          } catch {
            // Continue with system audio if mic is unavailable
          }
        }

        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        const dg = new DeepgramStreamClient();
        dgRef.current = dg;

        dg.connect(deepgramApiKey, language, {
          onOpen: () => setStatus("Listening (Deepgram Nova-3)"),
          onInterim: (text) => setInterimText(text),
          onFinal: (text) => {
            setInterimText("");
            setTranscripts((prev) => [
              ...prev,
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                text,
                timestamp: new Date().toLocaleTimeString(),
                source: micEnabledRef.current ? "mixed" : "system",
              },
            ]);
          },
          onError: (msg) => setError(msg),
          onClose: () => {
            setStatus("Disconnected");
          },
        });

        processor.onaudioprocess = (event) => {
          if (pausedRef.current) return;
          const channel = event.inputBuffer.getChannelData(0);
          dg.sendPcm16(floatTo16BitPCM(channel));
        };

        mixer.connect(processor);
        const muteOut = audioCtx.createGain();
        muteOut.gain.value = 0;
        processor.connect(muteOut);
        muteOut.connect(audioCtx.destination);

        pausedRef.current = false;
        setIsRecording(true);
        setIsPaused(false);
      } catch (err) {
        stop();
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [stop]
  );

  const togglePause = useCallback(() => {
    if (!isRecording) return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setIsPaused(next);
    setStatus(next ? "Paused (pipeline alive)" : "Listening (Deepgram Nova-3)");
  }, [isRecording]);

  const toggleMic = useCallback(async () => {
    const next = !micEnabledRef.current;
    micEnabledRef.current = next;
    setMicEnabled(next);

    if (!isRecording || !audioCtxRef.current || !mixerRef.current) return;

    if (next) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = micStream;
        const micSource = audioCtxRef.current.createMediaStreamSource(micStream);
        micSourceRef.current = micSource;
        micSource.connect(mixerRef.current);
      } catch (err) {
        micEnabledRef.current = false;
        setMicEnabled(false);
        setError(err instanceof Error ? err.message : "Failed to enable mic");
      }
    } else {
      micSourceRef.current?.disconnect();
      micSourceRef.current = null;
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, [isRecording]);

  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setInterimText("");
  }, []);

  return {
    isRecording,
    isPaused,
    micEnabled,
    status,
    error,
    interimText,
    transcripts,
    start,
    stop,
    togglePause,
    toggleMic,
    clearTranscripts,
  };
}
