import http from "node:http";
import { pathToFileURL } from "node:url";
import { FenError } from "./fen.js";
import { GameError, GameSession } from "./game.js";

const DEFAULT_PORT = 8080;
const DEFAULT_HOST = "127.0.0.1";
const MAX_BODY_BYTES = 32 * 1024;

function sendJson(res: http.ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new GameError("Request body too large");
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new GameError("JSON request body must be an object");
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof GameError) {
      throw err;
    }
    throw new GameError("Invalid JSON request body");
  }
}

export function createChessServer(session = new GameSession()): http.Server {
  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      res.end();
      return;
    }

    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    const route = reqUrl.pathname.replace(/^\/api(?=\/|$)/, "") || "/";

    try {
      if (req.method === "GET" && route === "/health") {
        sendJson(res, 200, { ok: true, engine: "chess-coach-engine", milestone: "M0" });
        return;
      }

      if (req.method === "GET" && route === "/state") {
        sendJson(res, 200, session.getState());
        return;
      }

      if (req.method === "GET" && route === "/moves") {
        const state = session.getState();
        sendJson(res, 200, {
          fen: state.fen,
          sideToMove: state.sideToMove,
          legalMoves: state.legalMoves
        });
        return;
      }

      if (req.method === "POST" && route === "/new") {
        const body = await readJsonBody(req);
        const fen = typeof body.fen === "string" && body.fen.trim() ? body.fen : undefined;
        const state = fen ? session.loadFen(fen) : session.reset();
        sendJson(res, 200, state);
        return;
      }

      if (req.method === "POST" && route === "/fen") {
        const body = await readJsonBody(req);
        if (typeof body.fen !== "string") {
          throw new GameError("Missing 'fen' string");
        }
        sendJson(res, 200, session.loadFen(body.fen));
        return;
      }

      if (req.method === "POST" && route === "/move") {
        const body = await readJsonBody(req);
        const state = session.applyMoveInput({
          uci: typeof body.uci === "string" ? body.uci : undefined,
          from: typeof body.from === "string" ? body.from : undefined,
          to: typeof body.to === "string" ? body.to : undefined,
          promotion: typeof body.promotion === "string" ? body.promotion : undefined,
          san: typeof body.san === "string" ? body.san : undefined
        });
        sendJson(res, 200, state);
        return;
      }

      if (req.method === "POST" && route === "/bot-move") {
        const body = await readJsonBody(req);
        const depth = typeof body.depth === "number" ? body.depth : 3;
        const result = session.playBotMove(depth);
        sendJson(res, 200, {
          state: result.state,
          search: {
            uci: result.search.uci,
            san: result.search.san,
            scoreCp: result.search.scoreCp,
            mateIn: result.search.mateIn,
            depth: result.search.depth,
            nodes: result.search.nodes
          }
        });
        return;
      }

      if (req.method === "POST" && route === "/undo") {
        const body = await readJsonBody(req);
        const count = typeof body.count === "number" ? body.count : 1;
        sendJson(res, 200, session.undo(count));
        return;
      }

      sendJson(res, 404, { error: `Unknown endpoint: ${req.method} ${reqUrl.pathname}` });
    } catch (err) {
      if (err instanceof FenError || err instanceof GameError) {
        sendJson(res, 400, { error: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : "Internal server error";
      sendJson(res, 500, { error: message });
    }
  });
}

export function startServer(port = DEFAULT_PORT, host = DEFAULT_HOST): Promise<http.Server> {
  return new Promise((resolve, reject) => {
    const server = createChessServer();
    server.once("error", reject);
    server.listen(port, host, () => {
      resolve(server);
    });
  });
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const portEnv = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : DEFAULT_PORT;
  const port = Number.isInteger(portEnv) && portEnv > 0 ? portEnv : DEFAULT_PORT;
  startServer(port, DEFAULT_HOST)
    .then(() => {
      console.log(`Chess Coach engine server listening on http://${DEFAULT_HOST}:${port}`);
    })
    .catch((err) => {
      console.error("Failed to start server:", err);
      process.exit(1);
    });
}
