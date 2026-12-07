import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupportedLanguageCode } from '../data/wonProfile';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type TransportMode = 'ws' | 'serverless';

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

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function float32ToPcmBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return uint8ToBase64(new Uint8Array(int16.buffer));
}

function encodeWavBase64(chunks: Float32Array[], sampleRate = 16000): string {
  let totalSamples = 0;
  for (const chunk of chunks) {
    totalSamples += chunk.length;
  }
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return uint8ToBase64(new Uint8Array(buffer));
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function base64PcmToFloat32(base64: string): Float32Array {
  const view = new DataView(base64ToArrayBuffer(base64));
  const sampleCount = Math.floor(view.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function computeBufferRms(samples: Float32Array): number {
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / Math.max(1, samples.length));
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

async function detectLiveWsSupport(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch('/api/health', { signal: controller.signal });
    if (!res.ok) return false;
    const data = (await res.json()) as { liveWs?: boolean };
    return Boolean(data.liveWs);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function useWonnyLive() {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [hasMicrophone, setHasMicrophone] = useState(false);
  const [isAssistantSpeaking, setIsAssistantSpeaking] = useState(false);
  const [isProcessingTurn, setIsProcessingTurn] = useState(false);
  const [language, setLanguage] = useState<SupportedLanguageCode>('auto');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);

  const transportModeRef = useRef<TransportMode>('ws');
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

  const statusRef = useRef<ConnectionStatus>('idle');
  const isMutedRef = useRef(false);
  const isAssistantSpeakingRef = useRef(false);
  const isProcessingTurnRef = useRef(false);
  const languageRef = useRef<SupportedLanguageCode>('auto');
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const pendingTextRef = useRef<string | null>(null);
  const audioLevelsRef = useRef<AudioLevels>({ input: 0, output: 0 });
  const abortControllerRef = useRef<AbortController | null>(null);

  // Serverless VAD buffers
  const preRollRef = useRef<Float32Array[]>([]);
  const utteranceChunksRef = useRef<Float32Array[]>([]);
  const vadSpeakingRef = useRef(false);
  const vadSilenceMsRef = useRef(0);
  const vadTotalMsRef = useRef(0);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isAssistantSpeakingRef.current = isAssistantSpeaking;
  }, [isAssistantSpeaking]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  const resetVad = useCallback(() => {
    preRollRef.current = [];
    utteranceChunksRef.current = [];
    vadSpeakingRef.current = false;
    vadSilenceMsRef.current = 0;
    vadTotalMsRef.current = 0;
  }, []);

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
    isAssistantSpeakingRef.current = false;
    setIsAssistantSpeaking(false);
  }, []);

  const cleanupResources = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    audioLevelsRef.current = { input: 0, output: 0 };

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    resetVad();
    stopPlayback();
    isProcessingTurnRef.current = false;
    setIsProcessingTurn(false);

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
    setHasMicrophone(false);

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
  }, [resetVad, stopPlayback]);

  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [cleanupResources]);

  const appendTranscript = useCallback(
    (role: 'user' | 'assistant', chunkText: string, finalized = false) => {
      if (!chunkText) return;
      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (!finalized && last && last.role === role && !last.finalized) {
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
            finalized,
          },
        ];
      });
    },
    [],
  );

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
    isAssistantSpeakingRef.current = true;
    setIsAssistantSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        isAssistantSpeakingRef.current = false;
        setIsAssistantSpeaking(false);
      }
    };

    source.start(startTime);
  }, []);

  const playWavAudio = useCallback(async (base64Wav: string) => {
    const outputCtx = outputAudioCtxRef.current;
    const outputAnalyser = outputAnalyserRef.current;
    if (!outputCtx || !outputAnalyser || !base64Wav) return;

    if (outputCtx.state === 'suspended') {
      await outputCtx.resume().catch(() => {});
    }

    const wavBuffer = base64ToArrayBuffer(base64Wav);
    const decoded = await outputCtx.decodeAudioData(wavBuffer);

    const source = outputCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(outputAnalyser);

    const now = outputCtx.currentTime;
    const startTime = Math.max(now + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + decoded.duration;

    activeSourcesRef.current.add(source);
    isAssistantSpeakingRef.current = true;
    setIsAssistantSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        isAssistantSpeakingRef.current = false;
        setIsAssistantSpeaking(false);
      }
    };

    source.start(startTime);
  }, []);

  const submitServerlessTurn = useCallback(
    async (payload: {
      audioBase64?: string;
      audioMimeType?: string;
      text?: string;
      alreadyAppendedUser?: boolean;
    }) => {
      if (isProcessingTurnRef.current) return;
      isProcessingTurnRef.current = true;
      setIsProcessingTurn(true);
      setErrorMessage(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch('/api/voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64: payload.audioBase64,
            audioMimeType: payload.audioMimeType,
            text: payload.text,
            language: languageRef.current,
            history: transcriptRef.current.slice(-10).map((item) => ({
              role: item.role,
              text: item.text,
            })),
          }),
        });

        const data = (await res.json()) as {
          userText?: string;
          assistantText?: string;
          audioBase64?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Voice request failed.');
        }

        if (data.userText && !payload.alreadyAppendedUser) {
          appendTranscript('user', data.userText, true);
        }
        if (data.assistantText) {
          appendTranscript('assistant', data.assistantText, true);
        }
        if (data.audioBase64) {
          await playWavAudio(data.audioBase64);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const msg = err instanceof Error ? err.message : 'Unable to reach voice API.';
        setErrorMessage(msg);
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        isProcessingTurnRef.current = false;
        setIsProcessingTurn(false);
      }
    },
    [appendTranscript, playWavAudio],
  );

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

  const connect = useCallback(
    async (options?: { requireMic?: boolean }) => {
      const requireMic = options?.requireMic ?? true;
      if (statusRef.current === 'connecting' || statusRef.current === 'connected') {
        return;
      }

      setErrorMessage(null);
      statusRef.current = 'connecting';
      setStatus('connecting');

      try {
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch (micErr) {
          if (requireMic) {
            throw micErr;
          }
        }

        mediaStreamRef.current = stream;
        setHasMicrophone(Boolean(stream));
        if (!stream) {
          setIsMuted(true);
        } else {
          setIsMuted(false);
        }

        const outputCtx = new AudioContext({ sampleRate: 24000 });
        outputAudioCtxRef.current = outputCtx;
        if (outputCtx.state === 'suspended') await outputCtx.resume();

        const outputAnalyser = outputCtx.createAnalyser();
        outputAnalyser.fftSize = 256;
        outputAnalyser.connect(outputCtx.destination);
        outputAnalyserRef.current = outputAnalyser;

        const supportsWs = await detectLiveWsSupport();
        transportModeRef.current = supportsWs ? 'ws' : 'serverless';

        let ws: WebSocket | null = null;

        if (supportsWs) {
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          ws = new WebSocket(
            `${protocol}//${window.location.host}/live?lang=${languageRef.current}`,
          );
          wsRef.current = ws;
        }

        if (stream) {
          const inputCtx = new AudioContext({ sampleRate: 16000 });
          inputAudioCtxRef.current = inputCtx;
          if (inputCtx.state === 'suspended') await inputCtx.resume();

          const inputAnalyser = inputCtx.createAnalyser();
          inputAnalyser.fftSize = 256;
          inputAnalyserRef.current = inputAnalyser;

          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          const silentGain = inputCtx.createGain();
          silentGain.gain.value = 0;

          source.connect(inputAnalyser);
          inputAnalyser.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(inputCtx.destination);
          processorRef.current = processor;

          processor.onaudioprocess = (event) => {
            if (isMutedRef.current) return;

            const rawChannel = event.inputBuffer.getChannelData(0);
            const resampled = downsampleBuffer(rawChannel, inputCtx.sampleRate, 16000);

            if (transportModeRef.current === 'ws') {
              if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
              const base64 = float32ToPcmBase64(resampled);
              wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
              return;
            }

            // Serverless VAD turn capture
            if (isAssistantSpeakingRef.current || isProcessingTurnRef.current) {
              resetVad();
              return;
            }

            const chunkCopy = new Float32Array(resampled);
            const chunkMs = (chunkCopy.length / 16000) * 1000;
            const rms = computeBufferRms(chunkCopy);

            if (!vadSpeakingRef.current) {
              preRollRef.current.push(chunkCopy);
              if (preRollRef.current.length > 2) {
                preRollRef.current.shift();
              }
              if (rms >= 0.025) {
                vadSpeakingRef.current = true;
                vadSilenceMsRef.current = 0;
                utteranceChunksRef.current = [...preRollRef.current];
                preRollRef.current = [];
                vadTotalMsRef.current = utteranceChunksRef.current.length * chunkMs;
              }
            } else {
              utteranceChunksRef.current.push(chunkCopy);
              vadTotalMsRef.current += chunkMs;

              if (rms >= 0.018) {
                vadSilenceMsRef.current = 0;
              } else {
                vadSilenceMsRef.current += chunkMs;
              }

              const shouldFlush =
                (vadSilenceMsRef.current >= 900 && vadTotalMsRef.current >= 450) ||
                vadTotalMsRef.current >= 14000;

              if (shouldFlush) {
                const chunksToSend = utteranceChunksRef.current;
                resetVad();
                const wavBase64 = encodeWavBase64(chunksToSend, 16000);
                void submitServerlessTurn({
                  audioBase64: wavBase64,
                  audioMimeType: 'audio/wav',
                });
              }
            }
          };
        }

        startLevelMeter();

        if (!ws) {
          // Serverless mode ready immediately
          statusRef.current = 'connected';
          setStatus('connected');
          if (pendingTextRef.current) {
            const queued = pendingTextRef.current;
            pendingTextRef.current = null;
            appendTranscript('user', queued, true);
            void submitServerlessTurn({ text: queued, alreadyAppendedUser: true });
          }
          return;
        }

        let reachedReady = false;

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
              reachedReady = true;
              statusRef.current = 'connected';
              setStatus('connected');
              if (pendingTextRef.current) {
                const queued = pendingTextRef.current;
                pendingTextRef.current = null;
                appendTranscript('user', queued, true);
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
              statusRef.current = 'error';
              setStatus('error');
              cleanupResources();
            } else if (msg.type === 'closed') {
              if (wsRef.current === ws) {
                statusRef.current = 'idle';
                setStatus('idle');
                cleanupResources();
              }
            }
          } catch {
            // Ignore malformed frame.
          }
        };

        ws.onerror = () => {
          if (!reachedReady && wsRef.current === ws) {
            // Fallback seamlessly to serverless mode if WebSocket handshake fails
            wsRef.current = null;
            transportModeRef.current = 'serverless';
            statusRef.current = 'connected';
            setStatus('connected');
            if (pendingTextRef.current) {
              const queued = pendingTextRef.current;
              pendingTextRef.current = null;
              appendTranscript('user', queued, true);
              void submitServerlessTurn({ text: queued, alreadyAppendedUser: true });
            }
            return;
          }
          setErrorMessage('Unable to reach the live voice server. Please try again.');
          statusRef.current = 'error';
          setStatus('error');
          cleanupResources();
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            setStatus((prev) => {
              const next = prev === 'error' ? 'error' : 'idle';
              statusRef.current = next;
              return next;
            });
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
        statusRef.current = 'error';
        setStatus('error');
        cleanupResources();
      }
    },
    [
      appendTranscript,
      cleanupResources,
      finalizeTurns,
      resetVad,
      scheduleOutputAudio,
      startLevelMeter,
      stopPlayback,
      submitServerlessTurn,
    ],
  );

  const disconnect = useCallback(() => {
    pendingTextRef.current = null;
    cleanupResources();
    finalizeTurns();
    statusRef.current = 'idle';
    setStatus('idle');
    setErrorMessage(null);
  }, [cleanupResources, finalizeTurns]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const changeLanguage = useCallback((nextLang: SupportedLanguageCode) => {
    setLanguage(nextLang);
    languageRef.current = nextLang;
    if (
      transportModeRef.current === 'ws' &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN
    ) {
      wsRef.current.send(JSON.stringify({ type: 'language', language: nextLang }));
    }
  }, []);

  const sendTextPrompt = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (statusRef.current === 'connected') {
        if (
          transportModeRef.current === 'ws' &&
          wsRef.current &&
          wsRef.current.readyState === WebSocket.OPEN
        ) {
          appendTranscript('user', trimmed, true);
          wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
          return;
        }
        if (transportModeRef.current === 'serverless') {
          stopPlayback();
          appendTranscript('user', trimmed, true);
          void submitServerlessTurn({ text: trimmed, alreadyAppendedUser: true });
          return;
        }
      }

      pendingTextRef.current = trimmed;
      await connect({ requireMic: false });
    },
    [appendTranscript, connect, stopPlayback, submitServerlessTurn],
  );

  const clearTranscript = useCallback(() => {
    setTranscript([]);
  }, []);

  return {
    status,
    errorMessage,
    isMuted,
    hasMicrophone,
    isAssistantSpeaking,
    isProcessingTurn,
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
