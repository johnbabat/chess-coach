import { describe, expect, it } from "vitest";
import {
  START_FEN,
  getLegalMoves,
  moveToSan,
  moveToUci,
  parseFen,
  parseSanMove,
  parseUciMove
} from "../src/index.js";

describe("legal move generator and SAN/UCI notation", () => {
  it("generates 20 legal moves from the starting position with accurate SAN", () => {
    const board = parseFen(START_FEN);
    const moves = getLegalMoves(board);
    expect(moves).toHaveLength(20);

    const sans = moves.map((m) => moveToSan(board, m, moves));
    expect(sans).toContain("e4");
    expect(sans).toContain("Nf3");
    expect(sans).toContain("Nc3");
  });

  it("handles castling legality, transit-square attacks, and check blocks", () => {
    // f1 attacked by rook on f8 -> White can only castle queenside, not kingside
    const noKingside = parseFen("1k3r2/8/8/8/8/8/8/R3K2R w KQ - 0 1");
    const ucis = getLegalMoves(noKingside).map(moveToUci);
    expect(ucis).not.toContain("e1g1");
    expect(ucis).toContain("e1c1");

    // b1 attacked does NOT prevent queenside castling (only d1 and c1 matter)
    const b1Attacked = parseFen("1r2k3/8/8/8/8/8/8/R3K2R w KQ - 0 1");
    const b1Ucis = getLegalMoves(b1Attacked).map(moveToUci);
    expect(b1Ucis).toContain("e1c1");
    expect(b1Ucis).toContain("e1g1");

    // In check -> cannot castle
    const inCheck = parseFen("1k2r3/8/8/8/8/8/8/R3K2R w KQ - 0 1");
    const checkUcis = getLegalMoves(inCheck).map(moveToUci);
    expect(checkUcis).not.toContain("e1g1");
    expect(checkUcis).not.toContain("e1c1");
  });

  it("enforces en-passant horizontal discovered check pin rule", () => {
    // King on a5, pawn on b5, black pawn on c5 (just pushed), black rook on h5 -> bxc6 is ILLEGAL!
    const epHorizPin = parseFen("8/8/8/KPp4r/8/8/8/4k3 w - c6 0 1");
    const ucis = getLegalMoves(epHorizPin).map(moveToUci);
    expect(ucis).not.toContain("b5c6");

    // Ep resolving a check by capturing the checking pawn
    const epSavesCheck = parseFen("8/8/8/3pP3/4K3/8/8/4k3 w - d6 0 1"); // black pawn on d5 checks e4
    const epCheckUcis = getLegalMoves(epSavesCheck).map(moveToUci);
    expect(epCheckUcis).toContain("e5d6");
  });

  it("generates all 4 promotion choices and formats SAN disambiguation, check, and mate", () => {
    const promo = parseFen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const promoUcis = getLegalMoves(promo).map(moveToUci);
    expect(promoUcis).toEqual(expect.arrayContaining(["a7a8q", "a7a8r", "a7a8b", "a7a8n"]));

    // Two rooks on a1 and h1 can both move to d1 -> Rad1 / Rhd1
    const disambig = parseFen("4k3/8/8/8/8/8/4K3/R6R w - - 0 1");
    const m = parseUciMove(disambig, "a1d1")!;
    expect(moveToSan(disambig, m)).toBe("Rad1");

    // Rank disambiguation: rooks on a1 and a5 -> R1a3 / R5a3
    const rankDisambig = parseFen("4k3/8/8/R7/8/8/8/R3K3 w - - 0 1");
    const m2 = parseUciMove(rankDisambig, "a1a3")!;
    expect(moveToSan(rankDisambig, m2)).toBe("R1a3");

    // Fool's mate checkmate symbol '#'
    const fools = parseFen("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2");
    const mateMove = parseSanMove(fools, "Qh4#")!;
    expect(mateMove).not.toBeNull();
    expect(moveToSan(fools, mateMove)).toBe("Qh4#");
  });

  it("handles double check by allowing only king moves", () => {
    const doubleCheck = parseFen("k3r3/8/8/8/8/5n2/3P4/3QK3 w - - 0 1");
    const moves = getLegalMoves(doubleCheck);
    for (const m of moves) {
      expect(moveToUci(m).startsWith("e1")).toBe(true);
    }
  });
});
