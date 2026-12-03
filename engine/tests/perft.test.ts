import { describe, expect, it } from "vitest";
import { START_FEN, divide, parseFen, perft } from "../src/index.js";

describe("Perft verification suite", () => {
  it("matches published node counts for starting position depths 1-4", () => {
    const board = parseFen(START_FEN);
    expect(perft(board, 1)).toBe(20);
    expect(perft(board, 2)).toBe(400);
    expect(perft(board, 3)).toBe(8902);
    expect(perft(board, 4)).toBe(197281);
  });

  it("matches published node counts for Kiwipete depths 1-3", () => {
    const kiwipete = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
    const board = parseFen(kiwipete);
    expect(perft(board, 1)).toBe(48);
    expect(perft(board, 2)).toBe(2039);
    expect(perft(board, 3)).toBe(97862);
  });

  it("matches published node counts for tricky en-passant & promotion Position 3 depths 1-5", () => {
    const pos3 = "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1";
    const board = parseFen(pos3);
    expect(perft(board, 1)).toBe(14);
    expect(perft(board, 2)).toBe(191);
    expect(perft(board, 3)).toBe(2812);
    expect(perft(board, 4)).toBe(43238);
    expect(perft(board, 5)).toBe(674624);
  });

  it("matches published node counts for Positions 4, 5, and 6 (promotions, checks, castling)", () => {
    const pos4 = "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1";
    const b4 = parseFen(pos4);
    expect(perft(b4, 1)).toBe(6);
    expect(perft(b4, 2)).toBe(264);
    expect(perft(b4, 3)).toBe(9467);

    const pos5 = "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8";
    const b5 = parseFen(pos5);
    expect(perft(b5, 1)).toBe(44);
    expect(perft(b5, 2)).toBe(1486);
    expect(perft(b5, 3)).toBe(62379);

    const pos6 = "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10";
    const b6 = parseFen(pos6);
    expect(perft(b6, 1)).toBe(46);
    expect(perft(b6, 2)).toBe(2079);
    expect(perft(b6, 3)).toBe(89890);
  });

  it("computes divide totals matching perft", () => {
    const board = parseFen(START_FEN);
    const res = divide(board, 3);
    expect(res.entries).toHaveLength(20);
    expect(res.total).toBe(8902);
  });
});
