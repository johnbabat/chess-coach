import { describe, expect, it } from "vitest";
import {
  BLACK,
  CASTLE_WK,
  CASTLE_WQ,
  E1,
  FLAG_CAPTURE,
  FLAG_DOUBLE_PAWN_PUSH,
  FLAG_EP_CAPTURE,
  FLAG_KING_CASTLE,
  FLAG_PROMO_CAP_Q,
  FLAG_QUIET,
  G1,
  H1,
  KING,
  NONE_PIECE,
  NO_SQUARE,
  PAWN,
  QUEEN,
  ROOK,
  START_FEN,
  WHITE,
  encodeMove,
  makePiece,
  parseFen,
  parseSquare,
  serializeFen
} from "../src/index.js";

describe("board state, makeMove/unmakeMove, and draws", () => {
  it("makes and unmakes double pawn push, en passant, castling, and promotion cleanly", () => {
    const start = parseFen(START_FEN);
    const e2e4 = encodeMove(parseSquare("e2")!, parseSquare("e4")!, FLAG_DOUBLE_PAWN_PUSH);
    const origHash = start.getHashPair();

    start.makeMove(e2e4);
    expect(start.sideToMove).toBe(BLACK);
    expect(start.enPassantSquare).toBe(parseSquare("e3"));
    expect(start.halfmoveClock).toBe(0);
    expect(serializeFen(start)).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");

    start.unmakeMove();
    expect(serializeFen(start)).toBe(START_FEN);
    expect(start.getHashPair()).toEqual(origHash);

    // En passant capture
    const epBoard = parseFen("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3");
    const epOrigFen = serializeFen(epBoard);
    const epOrigHash = epBoard.getHashPair();
    const epMove = encodeMove(parseSquare("e5")!, parseSquare("d6")!, FLAG_EP_CAPTURE);
    epBoard.makeMove(epMove);
    expect(epBoard.pieceAt(parseSquare("d5")!)).toBe(NONE_PIECE);
    expect(epBoard.pieceAt(parseSquare("d6")!)).toBe(makePiece(WHITE, PAWN));
    epBoard.unmakeMove();
    expect(serializeFen(epBoard)).toBe(epOrigFen);
    expect(epBoard.getHashPair()).toEqual(epOrigHash);

    // Castling
    const castleBoard = parseFen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    const castleMove = encodeMove(E1, G1, FLAG_KING_CASTLE);
    castleBoard.makeMove(castleMove);
    expect(castleBoard.pieceAt(G1)).toBe(makePiece(WHITE, KING));
    expect(castleBoard.pieceAt(parseSquare("f1")!)).toBe(makePiece(WHITE, ROOK));
    expect(castleBoard.pieceAt(H1)).toBe(NONE_PIECE);
    expect(castleBoard.castlingRights & (CASTLE_WK | CASTLE_WQ)).toBe(0);
    castleBoard.unmakeMove();
    expect(serializeFen(castleBoard)).toBe("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");

    // Promotion capture
    const promoBoard = parseFen("3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1");
    const promoMove = encodeMove(parseSquare("e7")!, parseSquare("d8")!, FLAG_PROMO_CAP_Q);
    promoBoard.makeMove(promoMove);
    expect(promoBoard.pieceAt(parseSquare("d8")!)).toBe(makePiece(WHITE, QUEEN));
    promoBoard.unmakeMove();
    expect(serializeFen(promoBoard)).toBe("3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1");
  });

  it("strips opponent castling rights when a rook is captured on its home square", () => {
    const board = parseFen("r3k2r/8/8/8/8/8/1B6/4K3 w kq - 0 1");
    const capRook = encodeMove(parseSquare("b2")!, parseSquare("h8")!, FLAG_CAPTURE);
    board.makeMove(capRook);
    expect(serializeFen(board)).toBe("r3k2B/8/8/8/8/8/8/4K3 b q - 0 1");
    board.unmakeMove();
    expect(serializeFen(board)).toBe("r3k2r/8/8/8/8/8/1B6/4K3 w kq - 0 1");
  });

  it("detects fifty-move, threefold repetition, and insufficient material draws", () => {
    const fifty = parseFen("4k3/8/8/8/8/8/8/4K2R w - - 100 60");
    expect(fifty.isFiftyMoveDraw()).toBe(true);

    const kVsK = parseFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
    expect(kVsK.isInsufficientMaterial()).toBe(true);

    const kbVsK = parseFen("4k3/8/8/8/8/8/2B5/4K3 w - - 0 1");
    expect(kbVsK.isInsufficientMaterial()).toBe(true);

    const sameColorBishops = parseFen("4k3/2b5/8/8/8/8/2B5/4K3 w - - 0 1"); // c2 (dark) & c7 (light) -> different!
    expect(sameColorBishops.isInsufficientMaterial()).toBe(false);

    const actualSameColor = parseFen("4k3/1b6/8/8/8/8/2B5/4K3 w - - 0 1"); // c2 (2+1=3 light) & b7 (1+6=7 light) -> same!
    expect(actualSameColor.isInsufficientMaterial()).toBe(true);

    const knVsK = parseFen("4k3/8/8/8/8/8/2N5/4K3 w - - 0 1");
    expect(knVsK.isInsufficientMaterial()).toBe(true);

    const krVsK = parseFen("4k3/8/8/8/8/8/2R5/4K3 w - - 0 1");
    expect(krVsK.isInsufficientMaterial()).toBe(false);

    // Threefold repetition via Knight shuffle
    const rep = parseFen("4k3/8/8/8/8/8/8/4K1N1 w - - 0 1");
    const g1f3 = encodeMove(parseSquare("g1")!, parseSquare("f3")!, FLAG_QUIET);
    const f3g1 = encodeMove(parseSquare("f3")!, parseSquare("g1")!, FLAG_QUIET);
    const e8d8 = encodeMove(parseSquare("e8")!, parseSquare("d8")!, FLAG_QUIET);
    const d8e8 = encodeMove(parseSquare("d8")!, parseSquare("e8")!, FLAG_QUIET);
    expect(rep.isThreefoldRepetition()).toBe(false);
    // Cycle 1 -> returns to start (2nd occurrence)
    rep.makeMove(g1f3);
    rep.makeMove(e8d8);
    rep.makeMove(f3g1);
    rep.makeMove(d8e8);
    expect(rep.isThreefoldRepetition()).toBe(false);
    // Cycle 2 -> returns to start (3rd occurrence)
    rep.makeMove(g1f3);
    rep.makeMove(e8d8);
    rep.makeMove(f3g1);
    rep.makeMove(d8e8);
    expect(rep.isThreefoldRepetition()).toBe(true);
    expect(rep.enPassantSquare).toBe(NO_SQUARE);
  });
});
