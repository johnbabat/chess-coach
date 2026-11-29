import { isInCheck } from "./attacks.js";
import { Board } from "./board.js";
import { MAX_MOVES_PER_POS, generateLegalMoves } from "./movegen.js";
import {
  BISHOP,
  FILES,
  FLAG_KING_CASTLE,
  FLAG_QUEEN_CASTLE,
  KING,
  KNIGHT,
  Move,
  PAWN,
  PieceCode,
  PieceType,
  QUEEN,
  RANKS,
  ROOK,
  fileOf,
  isCaptureMove,
  isPromotionMove,
  moveFlags,
  moveFrom,
  moveTo,
  moveToUci,
  pieceTypeOf,
  promotionPieceType,
  rankOf,
  squareToString
} from "./types.js";

const SAN_BUF = new Uint32Array(MAX_MOVES_PER_POS);
const SAN_CHECK_BUF = new Uint32Array(MAX_MOVES_PER_POS);

function pieceLetter(pt: PieceType): string {
  switch (pt) {
    case KNIGHT:
      return "N";
    case BISHOP:
      return "B";
    case ROOK:
      return "R";
    case QUEEN:
      return "Q";
    case KING:
      return "K";
    case PAWN:
      return "";
  }
}

export function moveToSan(board: Board, move: Move, legalMoves?: readonly Move[]): string {
  const flags = moveFlags(move);
  let base: string;

  if (flags === FLAG_KING_CASTLE) {
    base = "O-O";
  } else if (flags === FLAG_QUEEN_CASTLE) {
    base = "O-O-O";
  } else {
    const from = moveFrom(move);
    const to = moveTo(move);
    const movedPiece = board.pieceAt(from) as PieceCode;
    const pt = pieceTypeOf(movedPiece);
    const capture = isCaptureMove(move);

    if (pt === PAWN) {
      base = capture ? `${FILES[fileOf(from)]}x${squareToString(to)}` : squareToString(to);
      if (isPromotionMove(move)) {
        const promo = promotionPieceType(move);
        if (promo !== null) {
          base += `=${pieceLetter(promo)}`;
        }
      }
    } else {
      let disambig = "";
      if (pt !== KING) {
        let peers: readonly Move[];
        if (legalMoves) {
          peers = legalMoves;
        } else {
          const count = generateLegalMoves(board, SAN_BUF, 0);
          peers = Array.from(SAN_BUF.subarray(0, count));
        }

        let needFile = false;
        let needRank = false;
        let hasCollision = false;

        const fromFile = fileOf(from);
        const fromRank = rankOf(from);

        for (let i = 0; i < peers.length; i++) {
          const other = peers[i];
          if (moveTo(other) !== to) continue;
          const otherFrom = moveFrom(other);
          if (otherFrom === from) continue;
          if (board.pieceAt(otherFrom) !== movedPiece) continue;

          hasCollision = true;
          if (fileOf(otherFrom) === fromFile) {
            needRank = true;
          }
          if (rankOf(otherFrom) === fromRank) {
            needFile = true;
          }
        }

        if (hasCollision) {
          if (!needFile && !needRank) {
            needFile = true;
          }
          if (needFile) disambig += FILES[fromFile];
          if (needRank) disambig += RANKS[fromRank];
        }
      }

      base = `${pieceLetter(pt)}${disambig}${capture ? "x" : ""}${squareToString(to)}`;
    }
  }

  // Determine check / checkmate suffix
  board.makeMove(move);
  let suffix = "";
  if (isInCheck(board, board.sideToMove)) {
    const replies = generateLegalMoves(board, SAN_CHECK_BUF, 0);
    suffix = replies === 0 ? "#" : "+";
  }
  board.unmakeMove();

  return base + suffix;
}

export function parseUciMove(board: Board, uci: string): Move | null {
  const normalized = uci.trim().toLowerCase();
  const count = generateLegalMoves(board, SAN_BUF, 0);
  for (let i = 0; i < count; i++) {
    const m = SAN_BUF[i];
    if (moveToUci(m) === normalized) {
      return m;
    }
  }
  return null;
}

export function parseSanMove(board: Board, san: string): Move | null {
  const clean = (s: string): string => s.trim().replace(/[+#!?]+$/g, "").replace(/0/g, "O");
  const target = clean(san);
  if (!target) return null;

  const count = generateLegalMoves(board, SAN_BUF, 0);
  const legal = Array.from(SAN_BUF.subarray(0, count));
  for (let i = 0; i < legal.length; i++) {
    const m = legal[i];
    if (clean(moveToSan(board, m, legal)) === target) {
      return m;
    }
  }
  return null;
}
