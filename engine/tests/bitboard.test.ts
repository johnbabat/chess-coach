import { describe, expect, it } from "vitest";
import {
  A1,
  A8,
  B1,
  BIT_HI,
  BIT_LO,
  FILE_MASKS,
  FLAG_CAPTURE,
  FLAG_EP_CAPTURE,
  FLAG_PROMO_CAP_Q,
  FLAG_QUIET,
  H1,
  H8,
  KNIGHT,
  QUEEN,
  RANK_MASKS,
  bigIntToWords,
  bitboardSquares,
  bitboardToBigInt,
  encodeMove,
  fileOf,
  forEachBit,
  formatBitboard,
  hasBit,
  isCaptureMove,
  isEnPassantMove,
  isPromotionMove,
  lsb64,
  moveFrom,
  moveTo,
  moveToUci,
  msb64,
  parseSquare,
  popcount32,
  popcount64,
  promotionPieceType,
  rankOf,
  squareIndex,
  squareToString
} from "../src/index.js";

describe("square and move encoding", () => {
  it("maps algebraic coordinates to LERF indices", () => {
    expect(A1).toBe(0);
    expect(H1).toBe(7);
    expect(A8).toBe(56);
    expect(H8).toBe(63);
    expect(squareIndex(4, 3)).toBe(28);
    expect(squareToString(28)).toBe("e4");
    expect(parseSquare("e4")).toBe(28);
    expect(parseSquare("z9")).toBeNull();
    expect(fileOf(28)).toBe(4);
    expect(rankOf(28)).toBe(3);
  });

  it("packs and unpacks move flags cleanly", () => {
    const quiet = encodeMove(parseSquare("e2")!, parseSquare("e4")!, FLAG_QUIET);
    expect(moveFrom(quiet)).toBe(12);
    expect(moveTo(quiet)).toBe(28);
    expect(isCaptureMove(quiet)).toBe(false);
    expect(isPromotionMove(quiet)).toBe(false);
    expect(moveToUci(quiet)).toBe("e2e4");

    const ep = encodeMove(parseSquare("e5")!, parseSquare("d6")!, FLAG_EP_CAPTURE);
    expect(isCaptureMove(ep)).toBe(true);
    expect(isEnPassantMove(ep)).toBe(true);

    const promoCap = encodeMove(parseSquare("e7")!, parseSquare("d8")!, FLAG_PROMO_CAP_Q);
    expect(isCaptureMove(promoCap)).toBe(true);
    expect(isPromotionMove(promoCap)).toBe(true);
    expect(promotionPieceType(promoCap)).toBe(QUEEN);
    expect(moveToUci(promoCap)).toBe("e7d8q");

    const cap = encodeMove(B1, parseSquare("c3")!, FLAG_CAPTURE);
    expect(isCaptureMove(cap)).toBe(true);
    expect(promotionPieceType(cap)).toBeNull();
    expect(KNIGHT).toBe(1);
  });
});

describe("64-bit bitboard primitives", () => {
  it("handles single bits across lo and hi words including bit 31 and bit 63", () => {
    const bit31 = squareIndex(7, 3); // h4 = 31
    expect(BIT_LO[bit31]).toBe(0x80000000);
    expect(BIT_HI[bit31]).toBe(0);
    expect(lsb64(BIT_LO[bit31], 0)).toBe(31);
    expect(msb64(BIT_LO[bit31], 0)).toBe(31);

    expect(BIT_LO[H8]).toBe(0);
    expect(BIT_HI[H8]).toBe(0x80000000);
    expect(lsb64(0, BIT_HI[H8])).toBe(63);
    expect(msb64(0, BIT_HI[H8])).toBe(63);
  });

  it("computes popcount, lsb, msb, and bit iteration accurately", () => {
    expect(popcount32(0)).toBe(0);
    expect(popcount32(0xffffffff)).toBe(32);
    expect(popcount64(0xffffffff, 0xffffffff)).toBe(64);
    expect(lsb64(0, 0)).toBe(-1);
    expect(msb64(0, 0)).toBe(-1);

    const [lo, hi] = bigIntToWords(0x8000_0000_8000_0001n);
    expect(popcount64(lo, hi)).toBe(3);
    expect(lsb64(lo, hi)).toBe(0);
    expect(msb64(lo, hi)).toBe(63);
    expect(hasBit(lo, hi, 0)).toBe(true);
    expect(hasBit(lo, hi, 31)).toBe(true);
    expect(hasBit(lo, hi, 63)).toBe(true);
    expect(hasBit(lo, hi, 32)).toBe(false);

    const visited: number[] = [];
    forEachBit(lo, hi, (sq) => visited.push(sq));
    expect(visited).toEqual([0, 31, 63]);
    expect(bitboardToBigInt(lo, hi)).toBe(0x8000_0000_8000_0001n);
  });

  it("constructs rank and file masks correctly", () => {
    expect(bitboardSquares(FILE_MASKS[0], FILE_MASKS[1])).toEqual([
      "a1",
      "a2",
      "a3",
      "a4",
      "a5",
      "a6",
      "a7",
      "a8"
    ]);
    expect(bitboardSquares(RANK_MASKS[0], RANK_MASKS[1])).toEqual([
      "a1",
      "b1",
      "c1",
      "d1",
      "e1",
      "f1",
      "g1",
      "h1"
    ]);
    expect(formatBitboard(RANK_MASKS[0], RANK_MASKS[1])).toContain("1  1 1 1 1 1 1 1 1");
  });
});
