import { forEachBit } from "./bitboard.js";
import { Board } from "./board.js";
import {
  BISHOP,
  BLACK,
  KING,
  KNIGHT,
  PAWN,
  PieceType,
  QUEEN,
  ROOK,
  WHITE,
  makePiece
} from "./types.js";

export const PIECE_VALUES = new Int32Array([
  100,   // PAWN
  320,   // KNIGHT
  330,   // BISHOP
  500,   // ROOK
  900,   // QUEEN
  20000  // KING
]);

function flipRankTable(topDown: readonly number[]): Int16Array {
  const out = new Int16Array(64);
  for (let row = 0; row < 8; row++) {
    const rank = 7 - row;
    for (let file = 0; file < 8; file++) {
      out[(rank << 3) | file] = topDown[row * 8 + file];
    }
  }
  return out;
}

// Classic midgame piece-square tables written top-down (rank 8 -> rank 1) from White's perspective
const PAWN_PST = flipRankTable([
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 25, 25, 10,  5,  5,
   0,  0,  0, 20, 20,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0
]);

const KNIGHT_PST = flipRankTable([
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50
]);

const BISHOP_PST = flipRankTable([
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20
]);

const ROOK_PST = flipRankTable([
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0
]);

const QUEEN_PST = flipRankTable([
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20
]);

const KING_PST = flipRankTable([
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20
]);

const PST_TABLES: readonly Int16Array[] = [
  PAWN_PST,
  KNIGHT_PST,
  BISHOP_PST,
  ROOK_PST,
  QUEEN_PST,
  KING_PST
];

const EVAL_PIECE_TYPES: readonly PieceType[] = [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING];

export function evaluateWhitePerspective(board: Board): number {
  let score = 0;

  for (const pt of EVAL_PIECE_TYPES) {
    const baseVal = PIECE_VALUES[pt];
    const table = PST_TABLES[pt];

    const wIdx = makePiece(WHITE, pt) * 2;
    forEachBit(board.pieces[wIdx], board.pieces[wIdx + 1], (sq) => {
      score += baseVal + table[sq];
    });

    const bIdx = makePiece(BLACK, pt) * 2;
    forEachBit(board.pieces[bIdx], board.pieces[bIdx + 1], (sq) => {
      score -= baseVal + table[sq ^ 56];
    });
  }

  return score;
}

export function evaluateSideToMove(board: Board): number {
  const whiteScore = evaluateWhitePerspective(board);
  return board.sideToMove === WHITE ? whiteScore : -whiteScore;
}

export function materialBalanceCp(board: Board): number {
  let diff = 0;
  for (const pt of [PAWN, KNIGHT, BISHOP, ROOK, QUEEN] as const) {
    const val = PIECE_VALUES[pt];
    const wIdx = makePiece(WHITE, pt) * 2;
    const bIdx = makePiece(BLACK, pt) * 2;
    forEachBit(board.pieces[wIdx], board.pieces[wIdx + 1], () => {
      diff += val;
    });
    forEachBit(board.pieces[bIdx], board.pieces[bIdx + 1], () => {
      diff -= val;
    });
  }
  return diff;
}
