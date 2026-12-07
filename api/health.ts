import type { IncomingMessage, ServerResponse } from "http";

export default function handler(
  _req: IncomingMessage,
  res: ServerResponse & {
    status?: (code: number) => typeof res;
    json?: (data: unknown) => void;
  },
) {
  const payload = JSON.stringify({ ok: true, liveWs: false });
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.end(payload);
}
