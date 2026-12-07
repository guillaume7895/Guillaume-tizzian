import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality } from "@google/genai";
import type { LiveServerMessage } from "@google/genai";
import {
  buildWonnySystemInstruction,
  type SupportedLanguageCode,
} from "./src/data/wonProfile.ts";
import voiceHandler from "./api/voice.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Live API (BidiGenerateContent) requires v1beta on a dedicated module-scope client.
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const VALID_LANGUAGES = new Set<SupportedLanguageCode>([
  "auto",
  "fr",
  "en",
  "es",
  "pt",
  "ko",
]);

function parseLanguage(raw: unknown): SupportedLanguageCode {
  if (typeof raw === "string" && VALID_LANGUAGES.has(raw as SupportedLanguageCode)) {
    return raw as SupportedLanguageCode;
  }
  return "auto";
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, liveWs: true });
  });

  app.post("/api/voice", (req, res) => {
    void voiceHandler(req, res);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/live" });

  wss.on("connection", async (clientWs, req) => {
    if (!process.env.GEMINI_API_KEY) {
      sendJson(clientWs, {
        type: "error",
        message: "GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.",
      });
      clientWs.close(1011, "Missing API key");
      return;
    }

    const reqUrl = new URL(req.url || "/live", `http://${req.headers.host || "localhost"}`);
    const initialLanguage = parseLanguage(reqUrl.searchParams.get("lang"));

    let isClosed = false;
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const sessionPromise = liveAi.live
      .connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            // Charon provides a calm, articulate, executive male voice.
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: buildWonnySystemInstruction(initialLanguage),
        },
        callbacks: {
          onopen: () => {
            if (!isClosed) {
              sendJson(clientWs, { type: "ready", language: initialLanguage });
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (isClosed) return;
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text) {
              sendJson(clientWs, {
                type: "inputTranscript",
                text: content.inputTranscription.text,
              });
            }

            if (content.outputTranscription?.text) {
              sendJson(clientWs, {
                type: "outputTranscript",
                text: content.outputTranscription.text,
              });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson(clientWs, {
                  type: "audio",
                  data: part.inlineData.data,
                });
              }
            }

            if (content.interrupted) {
              sendJson(clientWs, { type: "interrupted" });
            }

            if (content.turnComplete) {
              sendJson(clientWs, { type: "turnComplete" });
            }
          },
          onerror: (err: unknown) => {
            const msg =
              err instanceof Error
                ? err.message
                : "Voice session encountered a connection error.";
            sendJson(clientWs, { type: "error", message: msg });
          },
          onclose: (event: unknown) => {
            if (!isClosed) {
              const reason =
                typeof event === "object" &&
                event !== null &&
                "reason" in event &&
                typeof (event as { reason?: unknown }).reason === "string"
                  ? (event as { reason: string }).reason
                  : "";
              sendJson(clientWs, { type: "closed", reason });
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.close();
              }
            }
          },
        },
      })
      .then((session) => {
        liveSession = session;
        if (isClosed) {
          session.close();
        }
        return session;
      })
      .catch((err: unknown) => {
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to connect to Gemini Live API.";
        sendJson(clientWs, { type: "error", message: msg });
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.close(1011, "Live connection failed");
        }
        return null;
      });

    clientWs.on("message", async (raw) => {
      if (isClosed) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
          language?: string;
        };
        const session = liveSession ?? (await sessionPromise);
        if (!session || isClosed) return;

        if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
          session.sendRealtimeInput({ text: msg.text.trim() });
        } else if (msg.type === "language") {
          const nextLang = parseLanguage(msg.language);
          session.sendContextUpdate({
            systemInstruction: buildWonnySystemInstruction(nextLang),
          });
          sendJson(clientWs, { type: "languageUpdated", language: nextLang });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Invalid message payload.";
        sendJson(clientWs, { type: "error", message: errMsg });
      }
    });

    clientWs.on("close", async () => {
      isClosed = true;
      try {
        const session = liveSession ?? (await sessionPromise);
        session?.close();
      } catch {
        // Session already closed or failed to open.
      }
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Rayquaza server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
