import { describe, expect, it } from "vitest";
import {
  START_FEN,
  evaluateWhitePerspective,
  materialBalanceCp,
  parseFen,
  searchBestMove
} from "../src/index.js";

describe("baseline evaluation and alpha-beta search", () => {
  it("evaluates symmetric starting position as equal (0 cp)", () => {
    const start = parseFen(START_FEN);
    expect(evaluateWhitePerspective(start)).toBe(0);
    expect(materialBalanceCp(start)).toBe(0);
  });

  it("finds mate in 1 immediately", () => {
    // White Queen on f3 + Bishop on c4 -> Qxf7#
    const mateIn1 = parseFen("r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 2 4");
    const res = searchBestMove(mateIn1, 3);
    expect(res.uci).toBe("f3f7");
    expect(res.san).toBe("Qxf7#");
    expect(res.mateIn).toBe(1);
    expect(res.scoreCp).toBeGreaterThan(90_000);
  });

  it("captures a free hanging queen rather than retreating", () => {
    const freeQueen = parseFen("4k3/8/8/3q4/8/3R4/8/4K3 w - - 0 1");
    const res = searchBestMove(freeQueen, 3);
    expect(res.uci).toBe("d3d5");
    expect(res.scoreCp).toBeGreaterThan(450);
  });

  it("finds forced mate in 2 (back rank deflection) at depth 3", () => {
    // 1. Qe8+ Rxe8 2. Rxe8#
    const backRank = parseFen("3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1");
    const res = searchBestMove(backRank, 3);
    expect(res.uci).toBe("e2e8");
    expect(res.mateIn).toBe(2);
  });
});
