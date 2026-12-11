import { ColorCode, GameStateDto, LegalMoveDto, MoveRecordDto, PieceSymbol } from "./types";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const VALID_PIECES = new Set<string>([
  "P",
  "N",
  "B",
  "R",
  "Q",
  "K",
  "p",
  "n",
  "b",
  "r",
  "q",
  "k"
]);

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export interface SquareDisplayInfo {
  square: string;
  fileIndex: number;
  rankIndex: number;
  isDark: boolean;
  fileLabel: string | null;
  rankLabel: string | null;
}

export interface MovePairRow {
  moveNumber: number;
  white?: MoveRecordDto;
  black?: MoveRecordDto;
}

export function pieceColor(piece: PieceSymbol): ColorCode {
  return piece === piece.toUpperCase() ? "w" : "b";
}

export function pieceName(piece: PieceSymbol): string {
  const colorLabel = pieceColor(piece) === "w" ? "White" : "Black";
  switch (piece.toUpperCase()) {
    case "P":
      return `${colorLabel} Pawn`;
    case "N":
      return `${colorLabel} Knight`;
    case "B":
      return `${colorLabel} Bishop`;
    case "R":
      return `${colorLabel} Rook`;
    case "Q":
      return `${colorLabel} Queen`;
    case "K":
      return `${colorLabel} King`;
    default:
      return colorLabel;
  }
}

/**
 * Parses the piece-placement segment of a FEN string into a map from square ("e4")
 * to PieceSymbol ("P", "k", etc.).
 */
export function parseFenPlacement(fen: string): Record<string, PieceSymbol> {
  const placement = fen.trim().split(/\s+/)[0] ?? "";
  const ranks = placement.split("/");
  if (ranks.length !== 8) {
    return {};
  }

  const pieces: Record<string, PieceSymbol> = {};
  for (let r = 0; r < 8; r++) {
    const rankNum = 8 - r;
    const rankStr = ranks[r];
    let fileIdx = 0;

    for (let i = 0; i < rankStr.length; i++) {
      const ch = rankStr[i];
      if (ch >= "1" && ch <= "8") {
        fileIdx += Number.parseInt(ch, 10);
      } else if (VALID_PIECES.has(ch) && fileIdx < 8) {
        const sq = `${FILES[fileIdx]}${rankNum}`;
        pieces[sq] = ch as PieceSymbol;
        fileIdx++;
      } else {
        return {};
      }
    }
  }
  return pieces;
}

/**
 * Maps a visual grid index (0..63, top-left to bottom-right) to board coordinates
 * based on board orientation ("w" = White at bottom, "b" = Black at bottom).
 */
export function getSquareDisplayInfo(
  gridIndex: number,
  orientation: ColorCode
): SquareDisplayInfo {
  const visualRow = Math.floor(gridIndex / 8); // 0..7 top to bottom
  const visualCol = gridIndex % 8; // 0..7 left to right

  const rankIndex = orientation === "w" ? 7 - visualRow : visualRow; // 0..7 (1..8)
  const fileIndex = orientation === "w" ? visualCol : 7 - visualCol; // 0..7 (a..h)

  const fileChar = FILES[fileIndex];
  const rankChar = String(rankIndex + 1);
  const isDark = (fileIndex + rankIndex) % 2 === 0; // a1 (0+0) is dark

  return {
    square: `${fileChar}${rankChar}`,
    fileIndex,
    rankIndex,
    isDark,
    fileLabel: visualRow === 7 ? fileChar : null,
    rankLabel: visualCol === 0 ? rankChar : null
  };
}

export function legalMovesFromSquare(
  legalMoves: readonly LegalMoveDto[],
  fromSquare: string
): LegalMoveDto[] {
  return legalMoves.filter((m) => m.from === fromSquare);
}

export function legalTargetsByDestination(
  legalMoves: readonly LegalMoveDto[],
  fromSquare: string
): Map<string, LegalMoveDto[]> {
  const map = new Map<string, LegalMoveDto[]>();
  for (const m of legalMoves) {
    if (m.from !== fromSquare) continue;
    const list = map.get(m.to);
    if (list) {
      list.push(m);
    } else {
      map.set(m.to, [m]);
    }
  }
  return map;
}

export function formatEvalScore(evalCp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    if (mateIn === 0) {
      return evalCp >= 0 ? "1-0" : "0-1";
    }
    return mateIn > 0 ? `+M${mateIn}` : `-M${Math.abs(mateIn)}`;
  }
  const pawns = evalCp / 100;
  if (Math.abs(pawns) < 0.005) {
    return "0.00";
  }
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(2)}`;
}

/**
 * Converts a White-perspective centipawn/mate evaluation to a [4%, 96%] White fill percentage
 * using a smooth tanh curve so slight advantages look balanced and big ones stand out clearly.
 */
export function evalToWhitePercent(evalCp: number, mateIn: number | null): number {
  if (mateIn !== null) {
    if (mateIn > 0 || (mateIn === 0 && evalCp > 0)) return 98;
    return 2;
  }
  const clamped = Math.max(-2500, Math.min(2500, evalCp));
  const pct = 50 + 46 * Math.tanh(clamped / 450);
  return Math.max(4, Math.min(96, Math.round(pct * 10) / 10));
}

export function groupMovesByFullMove(history: readonly MoveRecordDto[]): MovePairRow[] {
  const rows: MovePairRow[] = [];
  for (const move of history) {
    if (move.color === "w") {
      rows.push({ moveNumber: move.moveNumber, white: move });
    } else {
      const last = rows[rows.length - 1];
      if (last && last.moveNumber === move.moveNumber && !last.black) {
        last.black = move;
      } else {
        rows.push({ moveNumber: move.moveNumber, black: move });
      }
    }
  }
  return rows;
}

export function formatStatusMessage(state: GameStateDto, botThinking = false): string {
  if (state.status === "checkmate") {
    return `Checkmate — ${state.winner === "w" ? "White" : "Black"} wins`;
  }
  if (state.status === "stalemate") {
    return "Draw by stalemate";
  }
  if (state.status === "draw_fifty_move") {
    return "Draw by 50-move rule";
  }
  if (state.status === "draw_insufficient_material") {
    return "Draw by insufficient material";
  }
  if (state.status === "draw_repetition") {
    return "Draw by threefold repetition";
  }
  if (botThinking) {
    return `${state.sideToMove === "w" ? "White" : "Black"} (Engine) is thinking...`;
  }
  const side = state.sideToMove === "w" ? "White" : "Black";
  return state.inCheck ? `${side} to move — Check!` : `${side} to move`;
}
