import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { GameSession, START_FEN, createChessServer } from "../src/index.js";

describe("local HTTP JSON server API", () => {
  const servers: http.Server[] = [];

  afterEach(async () => {
    for (const s of servers.splice(0)) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
  });

  async function startTestServer(): Promise<string> {
    const server = createChessServer(new GameSession());
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Expected numeric port");
    }
    return `http://127.0.0.1:${addr.port}`;
  }

  it("supports health, state, moves, player move, bot move, FEN loading, and undo", async () => {
    const baseUrl = await startTestServer();

    const health = await fetch(`${baseUrl}/health`);
    expect(health.status).toBe(200);
    expect(health.headers.get("access-control-allow-origin")).toBe("*");
    expect(await health.json()).toMatchObject({ ok: true, milestone: "M0" });

    // /api prefix alias works identically to Vite proxy rewrite
    const stateRes = await fetch(`${baseUrl}/api/state`);
    const initialState = (await stateRes.json()) as { fen: string; legalMoves: unknown[] };
    expect(initialState.fen).toBe(START_FEN);
    expect(initialState.legalMoves).toHaveLength(20);

    // Apply player move e2e4
    const moveRes = await fetch(`${baseUrl}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: "e2", to: "e4" })
    });
    expect(moveRes.status).toBe(200);
    const afterE4 = (await moveRes.json()) as {
      sideToMove: string;
      history: Array<{ san: string }>;
      canUndo: boolean;
    };
    expect(afterE4.sideToMove).toBe("b");
    expect(afterE4.history[0].san).toBe("e4");
    expect(afterE4.canUndo).toBe(true);

    // Request bot move (Black response)
    const botRes = await fetch(`${baseUrl}/bot-move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ depth: 2 })
    });
    expect(botRes.status).toBe(200);
    const botJson = (await botRes.json()) as {
      state: { sideToMove: string; history: Array<{ san: string }> };
      search: { uci: string; depth: number; nodes: number };
    };
    expect(botJson.state.sideToMove).toBe("w");
    expect(botJson.state.history).toHaveLength(2);
    expect(botJson.search.depth).toBe(2);
    expect(botJson.search.nodes).toBeGreaterThan(0);

    // Undo 2 plies
    const undoRes = await fetch(`${baseUrl}/undo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count: 2 })
    });
    const afterUndo = (await undoRes.json()) as { fen: string; history: unknown[] };
    expect(afterUndo.fen).toBe(START_FEN);
    expect(afterUndo.history).toHaveLength(0);

    // Reject illegal move and invalid FEN with 400
    const badMove = await fetch(`${baseUrl}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uci: "e2e5" })
    });
    expect(badMove.status).toBe(400);

    const badFen = await fetch(`${baseUrl}/fen`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fen: "not a valid fen" })
    });
    expect(badFen.status).toBe(400);

    // Load custom FEN
    const customFen = "4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1";
    const loadRes = await fetch(`${baseUrl}/fen`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fen: customFen })
    });
    expect(loadRes.status).toBe(200);
    expect((await loadRes.json()) as { fen: string }).toMatchObject({ fen: customFen });
  });
});
