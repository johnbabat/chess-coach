import { describe, expect, it } from "vitest";
import { FenError, START_FEN, parseFen, serializeFen } from "../src/index.js";

describe("FEN parser and serializer", () => {
  const sampleFens = [
    START_FEN,
    "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
    "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
    "rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
    "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10"
  ];

  it("round-trips valid FEN strings losslessly", () => {
    for (const fen of sampleFens) {
      const board = parseFen(fen);
      expect(serializeFen(board)).toBe(fen);
    }
  });

  it("rejects malformed FENs with descriptive FenError messages", () => {
    expect(() => parseFen("")).toThrow(FenError);
    expect(() => parseFen("8/8/8/8/8/8/8/8 w - - 0 1")).toThrow(/king/i);
    expect(() => parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0")).toThrow(/6 FEN fields/);
    expect(() => parseFen("rnbqkbnr/pppppppp/44/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toThrow(/consecutive digits/i);
    expect(() => parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1")).toThrow(/side to move/i);
    expect(() => parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN1 w KQkq - 0 1")).toThrow(/Castling right 'K'/);
    expect(() => parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4 0 1")).toThrow(/En passant/);
    expect(() => parseFen("P7/8/8/8/8/8/k7/7K w - - 0 1")).toThrow(/Pawn cannot/);
    expect(() => parseFen("8/8/8/8/8/8/4k3/4K3 w - - 0 1")).toThrow(/adjacent/);
    expect(() => parseFen("4k3/8/8/8/8/8/8/4K3 w - - -1 1")).toThrow(/halfmove/i);
    expect(() => parseFen("4k3/8/8/8/8/8/8/4K3 w - - 0 0")).toThrow(/Fullmove/);
  });
});
