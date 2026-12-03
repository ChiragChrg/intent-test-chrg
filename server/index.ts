// The app's server: POST /api/chat answers through the astrologer-reply intent. After `npm run build`
// it also serves the built front end from dist/.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

import { closeConduit, conduit } from "./ai.js";
import { chat, type Reply } from "./chat.js";

const DIST = resolve("dist");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

async function readJSON(req: IncomingMessage): Promise<unknown> {
  let text = "";
  for await (const chunk of req) {
    text += String(chunk);
    if (text.length > 200_000) return null;
  }
  try {
    return JSON.parse(text || "{}");
  } catch {
    return null;
  }
}

function send(res: ServerResponse, { status, body }: Reply): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function serveStatic(url: string, res: ServerResponse): void {
  const path = normalize(decodeURIComponent(url.split("?")[0] ?? "/"));
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  if (!existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Run `npm run dev` for development, or `npm run build` first.");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}

const server = createServer((req, res) => {
  if (req.url === "/api/chat" && req.method === "POST") {
    void readJSON(req).then(async (body) => {
      const reply = await chat(body, async (intent, seed) => (await conduit()).run(intent, seed, { noUserResponse: true }));
      send(res, reply);
    }).catch((err: unknown) => {
      console.error(err);
      send(res, { status: 500, body: { error: "Something went wrong.", retry: true } });
    });
    return;
  }
  if (req.url?.startsWith("/api/")) return send(res, { status: 404, body: { error: "not found" } });
  serveStatic(req.url ?? "/", res);
});

server.listen(Number(process.env.PORT ?? 3000), () => {
  const at = server.address();
  console.log(`astrologer server listening on ${typeof at === "object" && at !== null ? at.port : at}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void closeConduit().finally(() => process.exit(0));
  });
}
