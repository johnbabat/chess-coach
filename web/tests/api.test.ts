import { describe, expect, it } from "vitest";
import { ApiError, FetchLike, createChessApiClient } from "../src/api";
import { START_FEN } from "../src/boardHelpers";

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("chessApi client", () => {
  it("calls expected endpoints and serializes payloads cleanly", async () => {
    const calls: Array<{ url: string; method: string; body: string | undefined }> = [];
    const fetchStub: FetchLike = async (url, init) => {
      calls.push({
        url,
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined
      });
      if (url.endsWith("/bot-move")) {
        return mockJsonResponse({
          state: { fen: START_FEN },
          search: { uci: "e7e5", san: "e5", scoreCp: 0, mateIn: null, depth: 3, nodes: 420 }
        });
      }
      if (url.endsWith("/health")) {
        return mockJsonResponse({ ok: true, engine: "chess-coach-engine", milestone: "M0" });
      }
      return mockJsonResponse({ fen: START_FEN });
    };

    const api = createChessApiClient("/api/", fetchStub);

    await api.checkHealth();
    await api.getState();
    await api.newGame();
    await api.loadFen(START_FEN);
    await api.submitMove({ from: "e7", to: "e8", promotion: "q" });
    const bot = await api.requestBotMove(3);
    await api.undoMoves(2);

    expect(bot.search.san).toBe("e5");
    expect(calls).toEqual([
      { url: "/api/health", method: "GET", body: undefined },
      { url: "/api/state", method: "GET", body: undefined },
      { url: "/api/new", method: "POST", body: "{}" },
      { url: "/api/fen", method: "POST", body: JSON.stringify({ fen: START_FEN }) },
      {
        url: "/api/move",
        method: "POST",
        body: JSON.stringify({ from: "e7", to: "e8", promotion: "q" })
      },
      { url: "/api/bot-move", method: "POST", body: JSON.stringify({ depth: 3 }) },
      { url: "/api/undo", method: "POST", body: JSON.stringify({ count: 2 }) }
    ]);
  });

  it("raises typed ApiError with server error details on non-2xx responses", async () => {
    const fetchStub: FetchLike = async () =>
      mockJsonResponse({ error: "Illegal UCI move: \"e2e5\"" }, 400);
    const api = createChessApiClient("/api", fetchStub);

    await expect(api.submitMove({ from: "e2", to: "e5" })).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      message: 'Illegal UCI move: "e2e5"'
    });
  });

  it("falls back to HTTP status message if error body is non-JSON", async () => {
    const fetchStub: FetchLike = async () => new Response("Bad Gateway", { status: 502 });
    const api = createChessApiClient("/api", fetchStub);

    try {
      await api.getState();
      expect.unreachable("Should have thrown ApiError");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(502);
      expect((err as ApiError).message).toBe("Request failed with HTTP 502");
    }
  });
});
