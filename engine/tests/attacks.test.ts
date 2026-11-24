import { describe, expect, it } from "vitest";
import {
  BETWEEN_BB,
  BIT_HI,
  BIT_LO,
  BLACK,
  KING_ATTACKS,
  KNIGHT_ATTACKS,
  LINE_BB,
  PAWN_ATTACKS,
  WHITE,
  bitboardSquares,
  isInCheck,
  isSquareAttacked,
  parseFen,
  parseSquare,
  writeBishopAttacks,
  writeQueenAttacks,
  writeRookAttacks
} from "../src/index.js";

describe("precomputed leaping tables and sliding ray attacks", () => {
  it("computes knight, king, and pawn attacks including board edge wrap guards", () => {
    const a1 = parseSquare("a1")!;
    expect(bitboardSquares(KNIGHT_ATTACKS[a1 * 2], KNIGHT_ATTACKS[a1 * 2 + 1]).sort()).toEqual(["b3", "c2"]);
    expect(bitboardSquares(KING_ATTACKS[a1 * 2], KING_ATTACKS[a1 * 2 + 1])).toEqual(["b1", "a2", "b2"]);

    const e4 = parseSquare("e4")!;
    expect(bitboardSquares(KNIGHT_ATTACKS[e4 * 2], KNIGHT_ATTACKS[e4 * 2 + 1]).sort()).toEqual([
      "c3",
      "c5",
      "d2",
      "d6",
      "f2",
      "f6",
      "g3",
      "g5"
    ]);

    const h2 = parseSquare("h2")!;
    expect(
      bitboardSquares(
        PAWN_ATTACKS[WHITE * 128 + h2 * 2],
        PAWN_ATTACKS[WHITE * 128 + h2 * 2 + 1]
      )
    ).toEqual(["g3"]);
    expect(
      bitboardSquares(
        PAWN_ATTACKS[BLACK * 128 + h2 * 2],
        PAWN_ATTACKS[BLACK * 128 + h2 * 2 + 1]
      )
    ).toEqual(["g1"]);
  });

  it("computes sliding rook, bishop, and queen attacks stopped by first blockers", () => {
    const out = new Uint32Array(2);
    const d4 = parseSquare("d4")!;
    const blockers = ["d6", "d7", "b4", "f6", "b2"].map((s) => parseSquare(s)!);
    let occLo = 0;
    let occHi = 0;
    for (const sq of blockers) {
      occLo |= BIT_LO[sq];
      occHi |= BIT_HI[sq];
    }

    writeRookAttacks(d4, occLo, occHi, out);
    expect(bitboardSquares(out[0], out[1]).sort()).toEqual([
      "b4",
      "c4",
      "d1",
      "d2",
      "d3",
      "d5",
      "d6",
      "e4",
      "f4",
      "g4",
      "h4"
    ]);

    writeBishopAttacks(d4, occLo, occHi, out);
    expect(bitboardSquares(out[0], out[1]).sort()).toEqual([
      "a7",
      "b2",
      "b6",
      "c3",
      "c5",
      "e3",
      "e5",
      "f2",
      "f6",
      "g1"
    ]);

    writeQueenAttacks(d4, occLo, occHi, out);
    expect(bitboardSquares(out[0], out[1]).length).toBe(21);
  });

  it("builds BETWEEN_BB and LINE_BB correctly", () => {
    const a1 = parseSquare("a1")!;
    const d4 = parseSquare("d4")!;
    const idx = (a1 * 64 + d4) * 2;
    expect(bitboardSquares(BETWEEN_BB[idx], BETWEEN_BB[idx + 1])).toEqual(["b2", "c3"]);
    expect(bitboardSquares(LINE_BB[idx], LINE_BB[idx + 1])).toEqual([
      "a1",
      "b2",
      "c3",
      "d4",
      "e5",
      "f6",
      "g7",
      "h8"
    ]);
  });

  it("detects checks and rejects FENs where non-moving side is in check", () => {
    const checkBoard = parseFen("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1");
    expect(isInCheck(checkBoard, BLACK)).toBe(true);
    expect(isInCheck(checkBoard, WHITE)).toBe(false);
    expect(isSquareAttacked(checkBoard, parseSquare("e8")!, WHITE)).toBe(true);

    expect(() => parseFen("4k3/8/8/8/8/8/4R3/4K3 w - - 0 1")).toThrow(/in check/i);
  });
});
