import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupportedLanguageCode } from '../data/wonProfile';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  finalized: boolean;
}

export interface AudioLevels {
  input: number;
  output: number;
}

function downsampleBuffer(
  buffer: Float32Array,
  inputSampleRate: number,
  outputSampleRate: number,
): Float32Array {
  if (inputSampleRate === outputSampleRate) {
    return buffer;
  }
  const ratio = inputSampleRate / outputSampleRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function float32ToPcmBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function computeAnalyserRms(analyser: AnalyserNode | null, buffer: Uint8Array<ArrayBuffer>): number {
  if (!analyser) return 0;
  analyser.getByteTimeDomainData(buffer);
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    const normalized = (buffer[i] - 128) / 128;
    sumSq += normalized * normalized;
  }
  return Math.min(1, Math.sqrt(sumSq / buffer.length) * 3.2);
}

export function useWonnyLive() {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isAssistantSpeaking, setIsAssistantSpeaking] = useState(false);
  const [language, setLanguage] = useState<SupportedLanguageCode>('auto');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  const isMutedRef = useRef(false);
  const languageRef = useRef<SupportedLanguageCode>('auto');
  const pendingTextRef = useRef<string | null>(null);
  const audioLevelsRef = useRef<AudioLevels>({ input: 0, output: 0 });

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const stopPlayback = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
      } catch {
        // Ignore nodes already ended.
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsAssistantSpeaking(false);
  }, []);

  const cleanupResources = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    audioLevelsRef.current = { input: 0, output: 0 };

    stopPlayback();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      } catch {
        // Ignore cleanup errors.
      }
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
  }, [stopPlayback]);

  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [cleanupResources]);

  const appendTranscript = useCallback((role: 'user' | 'assistant', chunkText: string) => {
    if (!chunkText) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && !last.finalized) {
        const needsSpace =
          last.text.length > 0 &&
          !/\s$/.test(last.text) &&
          !/^\s/.test(chunkText) &&
          !/^[.,!?;:'"’)\]]/.test(chunkText);
        const updated = {
          ...last,
          text: `${last.text}${needsSpace ? ' ' : ''}${chunkText}`,
        };
        return [...prev.slice(0, -1), updated];
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role,
          text: chunkText.trimStart(),
          finalized: false,
        },
      ];
    });
  }, []);

  const finalizeTurns = useCallback(() => {
    setTranscript((prev) =>
      prev.map((item) => (item.finalized ? item : { ...item, finalized: true })),
    );
  }, []);

  const scheduleOutputAudio = useCallback((base64Pcm: string) => {
    const outputCtx = outputAudioCtxRef.current;
    const outputAnalyser = outputAnalyserRef.current;
    if (!outputCtx || !outputAnalyser) return;

    if (outputCtx.state === 'suspended') {
      outputCtx.resume().catch(() => {});
    }

    const samples = base64PcmToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const buffer = outputCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outputAnalyser);

    const now = outputCtx.currentTime;
    const startTime = Math.max(now + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + buffer.duration;

    activeSourcesRef.current.add(source);
    setIsAssistantSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsAssistantSpeaking(false);
      }
    };

    source.start(startTime);
  }, []);

  const startLevelMeter = useCallback(() => {
    const inBuf = new Uint8Array(new ArrayBuffer(256));
    const outBuf = new Uint8Array(new ArrayBuffer(256));

    const tick = () => {
      const inLevel = isMutedRef.current
        ? 0
        : computeAnalyserRms(inputAnalyserRef.current, inBuf);
      const outLevel = computeAnalyserRms(outputAnalyserRef.current, outBuf);
      audioLevelsRef.current = {
        input: audioLevelsRef.current.input * 0.65 + inLevel * 0.35,
        output: audioLevelsRef.current.output * 0.65 + outLevel * 0.35,
      };
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, []);

  const connect = useCallback(async () => {
    if (wsRef.current && (status === 'connecting' || status === 'connected')) {
      return;
    }

    setErrorMessage(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;

      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();

      const inputAnalyser = inputCtx.createAnalyser();
      inputAnalyser.fftSize = 256;
      inputAnalyserRef.current = inputAnalyser;

      const outputAnalyser = outputCtx.createAnalyser();
      outputAnalyser.fftSize = 256;
      outputAnalyser.connect(outputCtx.destination);
      outputAnalyserRef.current = outputAnalyser;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(inputAnalyser);
      inputAnalyser.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);
      processorRef.current = processor;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${protocol}//${window.location.host}/live?lang=${languageRef.current}`,
      );
      wsRef.current = ws;

      processor.onaudioprocess = (event) => {
        if (isMutedRef.current) return;
        if (ws.readyState !== WebSocket.OPEN) return;

        const rawChannel = event.inputBuffer.getChannelData(0);
        const resampled = downsampleBuffer(rawChannel, inputCtx.sampleRate, 16000);
        const base64 = float32ToPcmBase64(resampled);
        ws.send(JSON.stringify({ type: 'audio', data: base64 }));
      };

      startLevelMeter();

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
            reason?: string;
          };

          if (msg.type === 'ready') {
            setStatus('connected');
            if (pendingTextRef.current) {
              const queued = pendingTextRef.current;
              pendingTextRef.current = null;
              appendTranscript('user', queued);
              finalizeTurns();
              ws.send(JSON.stringify({ type: 'text', text: queued }));
            }
          } else if (msg.type === 'audio' && msg.data) {
            scheduleOutputAudio(msg.data);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript('user', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript('assistant', msg.text);
          } else if (msg.type === 'turnComplete') {
            finalizeTurns();
          } else if (msg.type === 'interrupted') {
            stopPlayback();
            finalizeTurns();
          } else if (msg.type === 'error') {
            setErrorMessage(msg.message || 'Voice session encountered an error.');
            setStatus('error');
            cleanupResources();
          } else if (msg.type === 'closed') {
            if (wsRef.current === ws) {
              setStatus('idle');
              cleanupResources();
            }
          }
        } catch {
          // Ignore malformed frame.
        }
      };

      ws.onerror = () => {
        setErrorMessage('Unable to reach the live voice server. Please try again.');
        setStatus('error');
        cleanupResources();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
          cleanupResources();
        }
      };
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone access is required to speak with Rayquaza. Please allow microphone permission in your browser.'
          : err instanceof Error
            ? err.message
            : 'Unable to initialize microphone.';
      setErrorMessage(msg);
      setStatus('error');
      cleanupResources();
    }
  }, [
    appendTranscript,
    cleanupResources,
    finalizeTurns,
    scheduleOutputAudio,
    startLevelMeter,
    status,
    stopPlayback,
  ]);

  const disconnect = useCallback(() => {
    pendingTextRef.current = null;
    cleanupResources();
    finalizeTurns();
    setStatus('idle');
    setErrorMessage(null);
  }, [cleanupResources, finalizeTurns]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const changeLanguage = useCallback((nextLang: SupportedLanguageCode) => {
    setLanguage(nextLang);
    languageRef.current = nextLang;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'language', language: nextLang }));
    }
  }, []);

  const sendTextPrompt = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        appendTranscript('user', trimmed);
        finalizeTurns();
        wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
        return;
      }

      pendingTextRef.current = trimmed;
      await connect();
    },
    [appendTranscript, connect, finalizeTurns],
  );

  const clearTranscript = useCallback(() => {
    setTranscript([]);
  }, []);

  return {
    status,
    errorMessage,
    isMuted,
    isAssistantSpeaking,
    language,
    transcript,
    audioLevelsRef,
    connect,
    disconnect,
    toggleMute,
    changeLanguage,
    sendTextPrompt,
    clearTranscript,
  };
}
