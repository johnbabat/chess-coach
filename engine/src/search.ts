import { isInCheck } from "./attacks.js";
import { Board } from "./board.js";
import { PIECE_VALUES, evaluateSideToMove } from "./eval.js";
import { MAX_MOVES_PER_POS, generateLegalMoves } from "./movegen.js";
import { moveToSan } from "./notation.js";
import {
  Move,
  NONE_PIECE,
  PAWN,
  WHITE,
  isCaptureMove,
  isEnPassantMove,
  isPromotionMove,
  moveFrom,
  moveTo,
  moveToUci,
  pieceTypeOf,
  promotionPieceType
} from "./types.js";

export const MATE_SCORE = 100_000;
export const MATE_THRESHOLD = 90_000;
const MAX_SEARCH_PLY = 32;

const SEARCH_MOVES: Uint32Array[] = Array.from(
  { length: MAX_SEARCH_PLY },
  () => new Uint32Array(MAX_MOVES_PER_POS)
);
const SEARCH_SCORES: Int32Array[] = Array.from(
  { length: MAX_SEARCH_PLY },
  () => new Int32Array(MAX_MOVES_PER_POS)
);

export interface SearchResult {
  bestMove: Move | null;
  uci: string | null;
  san: string | null;
  scoreCp: number;
  sideToMoveScoreCp: number;
  mateIn: number | null;
  depth: number;
  nodes: number;
}

function scoreMove(board: Board, move: Move): number {
  let score = 0;
  if (isCaptureMove(move)) {
    const attacker = board.pieceAt(moveFrom(move));
    const attackerPt = attacker === NONE_PIECE ? PAWN : pieceTypeOf(attacker);
    const victimPt = isEnPassantMove(move)
      ? PAWN
      : (() => {
          const cap = board.pieceAt(moveTo(move));
          return cap === NONE_PIECE ? PAWN : pieceTypeOf(cap);
        })();
    score += 10_000 + PIECE_VALUES[victimPt] * 10 - PIECE_VALUES[attackerPt];
  }
  if (isPromotionMove(move)) {
    const promoPt = promotionPieceType(move);
    score += 8_000 + (promoPt !== null ? PIECE_VALUES[promoPt] : 0);
  }
  return score;
}

function pickNextMove(moves: Uint32Array, scores: Int32Array, start: number, count: number): void {
  let bestIdx = start;
  let bestScore = scores[start];
  for (let i = start + 1; i < count; i++) {
    if (scores[i] > bestScore) {
      bestScore = scores[i];
      bestIdx = i;
    }
  }
  if (bestIdx !== start) {
    const tmpM = moves[start];
    moves[start] = moves[bestIdx];
    moves[bestIdx] = tmpM;

    const tmpS = scores[start];
    scores[start] = scores[bestIdx];
    scores[bestIdx] = tmpS;
  }
}

interface SearchContext {
  nodes: number;
  bestMove: Move | null;
}

function negamax(
  board: Board,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
  ctx: SearchContext
): number {
  ctx.nodes++;

  if (ply > 0) {
    if (board.isFiftyMoveDraw() || board.isThreefoldRepetition() || board.isInsufficientMaterial()) {
      return 0;
    }
  }

  const moves = SEARCH_MOVES[ply];
  const scores = SEARCH_SCORES[ply];
  const count = generateLegalMoves(board, moves, 0);

  if (count === 0) {
    if (isInCheck(board, board.sideToMove)) {
      return -MATE_SCORE + ply;
    }
    return 0;
  }

  if (depth <= 0 || ply >= MAX_SEARCH_PLY - 1) {
    return evaluateSideToMove(board);
  }

  for (let i = 0; i < count; i++) {
    scores[i] = scoreMove(board, moves[i]);
  }

  let bestScore = -MATE_SCORE - 1000;
  let localBest: Move | null = null;

  for (let i = 0; i < count; i++) {
    pickNextMove(moves, scores, i, count);
    const move = moves[i];

    board.makeMove(move);
    const score = -negamax(board, depth - 1, ply + 1, -beta, -alpha, ctx);
    board.unmakeMove();

    if (score > bestScore) {
      bestScore = score;
      localBest = move;
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      break;
    }
  }

  if (ply === 0) {
    ctx.bestMove = localBest;
  }

  return bestScore;
}

export function searchBestMove(board: Board, depth = 3): SearchResult {
  const clampedDepth = Math.max(1, Math.min(5, Math.floor(depth)));
  const ctx: SearchContext = { nodes: 0, bestMove: null };

  const sideScore = negamax(board, clampedDepth, 0, -MATE_SCORE - 1000, MATE_SCORE + 1000, ctx);
  const whiteScore = board.sideToMove === WHITE ? sideScore : -sideScore;

  let mateIn: number | null = null;
  if (Math.abs(whiteScore) >= MATE_THRESHOLD) {
    const plies = MATE_SCORE - Math.abs(whiteScore);
    const movesToMate = Math.max(1, Math.ceil(plies / 2));
    mateIn = whiteScore > 0 ? movesToMate : -movesToMate;
  }

  const bestMove = ctx.bestMove;
  return {
    bestMove,
    uci: bestMove !== null ? moveToUci(bestMove) : null,
    san: bestMove !== null ? moveToSan(board, bestMove) : null,
    scoreCp: whiteScore,
    sideToMoveScoreCp: sideScore,
    mateIn,
    depth: clampedDepth,
    nodes: ctx.nodes
  };
}
