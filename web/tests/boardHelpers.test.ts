import { describe, expect, it } from "vitest";
import {
  START_FEN,
  evalToWhitePercent,
  formatEvalScore,
  formatStatusMessage,
  getSquareDisplayInfo,
  groupMovesByFullMove,
  legalTargetsByDestination,
  parseFenPlacement,
  pieceColor,
  pieceName
} from "../src/boardHelpers";
import { GameStateDto, LegalMoveDto, MoveRecordDto } from "../src/types";

function makeBaseState(overrides: Partial<GameStateDto> = {}): GameStateDto {
  return {
    fen: START_FEN,
    initialFen: START_FEN,
    sideToMove: "w",
    inCheck: false,
    checkSquare: null,
    status: "ongoing",
    winner: null,
    evalCp: 0,
    mateIn: null,
    lastMove: null,
    history: [],
    legalMoves: [],
    capturedByWhite: [],
    capturedByBlack: [],
    materialDiff: 0,
    canUndo: false,
    ...overrides
  };
}

describe("boardHelpers", () => {
  it("parses starting FEN placement accurately and rejects invalid placements", () => {
    const placement = parseFenPlacement(START_FEN);
    expect(placement["e1"]).toBe("K");
    expect(placement["e8"]).toBe("k");
    expect(placement["a2"]).toBe("P");
    expect(placement["d7"]).toBe("p");
    expect(placement["e4"]).toBeUndefined();

    expect(parseFenPlacement("invalid")).toEqual({});
    expect(parseFenPlacement("8/8/8/8/8/8/8/7X w - - 0 1")).toEqual({});
  });

  it("maps visual grid coordinates for White and Black orientations", () => {
    const topLeftWhite = getSquareDisplayInfo(0, "w");
    expect(topLeftWhite.square).toBe("a8");
    expect(topLeftWhite.isDark).toBe(false);
    expect(topLeftWhite.rankLabel).toBe("8");
    expect(topLeftWhite.fileLabel).toBeNull();

    const bottomRightWhite = getSquareDisplayInfo(63, "w");
    expect(bottomRightWhite.square).toBe("h1");
    expect(bottomRightWhite.isDark).toBe(false);
    expect(bottomRightWhite.fileLabel).toBe("h");

    const topLeftBlack = getSquareDisplayInfo(0, "b");
    expect(topLeftBlack.square).toBe("h1");
    expect(topLeftBlack.rankLabel).toBe("1");
  });

  it("groups promotion candidates by destination square", () => {
    const moves: LegalMoveDto[] = [
      {
        uci: "e7e8q",
        san: "e8=Q",
        from: "e7",
        to: "e8",
        promotion: "q",
        isCapture: false,
        isCastle: false,
        isEnPassant: false
      },
      {
        uci: "e7e8n",
        san: "e8=N",
        from: "e7",
        to: "e8",
        promotion: "n",
        isCapture: false,
        isCastle: false,
        isEnPassant: false
      },
      {
        uci: "a2a3",
        san: "a3",
        from: "a2",
        to: "a3",
        isCapture: false,
        isCastle: false,
        isEnPassant: false
      }
    ];

    const grouped = legalTargetsByDestination(moves, "e7");
    expect(grouped.get("e8")).toHaveLength(2);
    expect(grouped.get("a3")).toBeUndefined();
  });

  it("formats centipawn and mate scores cleanly", () => {
    expect(formatEvalScore(0, null)).toBe("0.00");
    expect(formatEvalScore(135, null)).toBe("+1.35");
    expect(formatEvalScore(-250, null)).toBe("-2.50");
    expect(formatEvalScore(99_999, 2)).toBe("+M2");
    expect(formatEvalScore(-99_999, -1)).toBe("-M1");
    expect(formatEvalScore(100_000, 0)).toBe("1-0");
    expect(evalToWhitePercent(0, null)).toBe(50);
    expect(evalToWhitePercent(100_000, 1)).toBe(98);
    expect(evalToWhitePercent(-100_000, -1)).toBe(2);
  });

  it("groups SAN history rows including games starting with Black to move", () => {
    const history: MoveRecordDto[] = [
      { ply: 1, moveNumber: 12, color: "b", uci: "c7c5", san: "c5", fenAfter: "" },
      { ply: 2, moveNumber: 13, color: "w", uci: "g1f3", san: "Nf3", fenAfter: "" },
      { ply: 3, moveNumber: 13, color: "b", uci: "d7d6", san: "d6", fenAfter: "" }
    ];
    const rows = groupMovesByFullMove(history);
    expect(rows).toHaveLength(2);
    expect(rows[0].moveNumber).toBe(12);
    expect(rows[0].white).toBeUndefined();
    expect(rows[0].black?.san).toBe("c5");
    expect(rows[1].white?.san).toBe("Nf3");
    expect(rows[1].black?.san).toBe("d6");
  });

  it("formats piece metadata and status banners accurately", () => {
    expect(pieceColor("Q")).toBe("w");
    expect(pieceColor("n")).toBe("b");
    expect(pieceName("Q")).toBe("White Queen");
    expect(pieceName("n")).toBe("Black Knight");

    expect(formatStatusMessage(makeBaseState())).toBe("White to move");
    expect(formatStatusMessage(makeBaseState({ sideToMove: "b" }), true)).toBe(
      "Black (Engine) is thinking..."
    );
    expect(formatStatusMessage(makeBaseState({ inCheck: true }))).toBe("White to move — Check!");
    expect(
      formatStatusMessage(makeBaseState({ status: "checkmate", winner: "b" }))
    ).toBe("Checkmate — Black wins");
    expect(formatStatusMessage(makeBaseState({ status: "stalemate" }))).toBe("Draw by stalemate");
    expect(formatStatusMessage(makeBaseState({ status: "draw_fifty_move" }))).toBe(
      "Draw by 50-move rule"
    );
    expect(formatStatusMessage(makeBaseState({ status: "draw_repetition" }))).toBe(
      "Draw by threefold repetition"
    );
    expect(
      formatStatusMessage(makeBaseState({ status: "draw_insufficient_material" }))
    ).toBe("Draw by insufficient material");
  });
});
