import { BIT_HI, BIT_LO } from "./bitboard.js";
import { Board } from "./board.js";
import {
  BISHOP,
  BLACK,
  Color,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  ROOK,
  Square,
  WHITE,
  makePiece,
  oppositeColor
} from "./types.js";

/** Leaping piece attack tables [sq * 2] = lo, [sq * 2 + 1] = hi */
export const KNIGHT_ATTACKS = new Uint32Array(128);
export const KING_ATTACKS = new Uint32Array(128);
/** Pawn attacks indexed by [color * 128 + sq * 2] */
export const PAWN_ATTACKS = new Uint32Array(256);

/** Directional ray tables [sq * 2] = lo, [sq * 2 + 1] = hi */
export const RAY_N = new Uint32Array(128);
export const RAY_S = new Uint32Array(128);
export const RAY_E = new Uint32Array(128);
export const RAY_W = new Uint32Array(128);
export const RAY_NE = new Uint32Array(128);
export const RAY_NW = new Uint32Array(128);
export const RAY_SE = new Uint32Array(128);
export const RAY_SW = new Uint32Array(128);

/** Squares strictly between sq1 and sq2 (aligned rays only) */
export const BETWEEN_BB = new Uint32Array(64 * 64 * 2);
/** Full edge-to-edge line containing sq1 and sq2 (aligned rays only) */
export const LINE_BB = new Uint32Array(64 * 64 * 2);

const KNIGHT_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1]
];

const KING_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1]
];

function fillRay(table: Uint32Array, sq: Square, df: number, dr: number): void {
  let f = (sq & 7) + df;
  let r = (sq >>> 3) + dr;
  const idx = sq * 2;
  while (f >= 0 && f < 8 && r >= 0 && r < 8) {
    const target = (r << 3) | f;
    table[idx] |= BIT_LO[target];
    table[idx + 1] |= BIT_HI[target];
    f += df;
    r += dr;
  }
}

(function initAttackTables() {
  for (let sq = 0; sq < 64; sq++) {
    const f = sq & 7;
    const r = sq >>> 3;
    const idx = sq * 2;

    for (const [df, dr] of KNIGHT_DELTAS) {
      const nf = f + df;
      const nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const target = (nr << 3) | nf;
        KNIGHT_ATTACKS[idx] |= BIT_LO[target];
        KNIGHT_ATTACKS[idx + 1] |= BIT_HI[target];
      }
    }

    for (const [df, dr] of KING_DELTAS) {
      const nf = f + df;
      const nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const target = (nr << 3) | nf;
        KING_ATTACKS[idx] |= BIT_LO[target];
        KING_ATTACKS[idx + 1] |= BIT_HI[target];
      }
    }

    // White pawn attacks (+rank)
    if (r + 1 < 8) {
      if (f - 1 >= 0) {
        const t = ((r + 1) << 3) | (f - 1);
        PAWN_ATTACKS[WHITE * 128 + idx] |= BIT_LO[t];
        PAWN_ATTACKS[WHITE * 128 + idx + 1] |= BIT_HI[t];
      }
      if (f + 1 < 8) {
        const t = ((r + 1) << 3) | (f + 1);
        PAWN_ATTACKS[WHITE * 128 + idx] |= BIT_LO[t];
        PAWN_ATTACKS[WHITE * 128 + idx + 1] |= BIT_HI[t];
      }
    }

    // Black pawn attacks (-rank)
    if (r - 1 >= 0) {
      if (f - 1 >= 0) {
        const t = ((r - 1) << 3) | (f - 1);
        PAWN_ATTACKS[BLACK * 128 + idx] |= BIT_LO[t];
        PAWN_ATTACKS[BLACK * 128 + idx + 1] |= BIT_HI[t];
      }
      if (f + 1 < 8) {
        const t = ((r - 1) << 3) | (f + 1);
        PAWN_ATTACKS[BLACK * 128 + idx] |= BIT_LO[t];
        PAWN_ATTACKS[BLACK * 128 + idx + 1] |= BIT_HI[t];
      }
    }

    fillRay(RAY_N, sq, 0, 1);
    fillRay(RAY_S, sq, 0, -1);
    fillRay(RAY_E, sq, 1, 0);
    fillRay(RAY_W, sq, -1, 0);
    fillRay(RAY_NE, sq, 1, 1);
    fillRay(RAY_NW, sq, -1, 1);
    fillRay(RAY_SE, sq, 1, -1);
    fillRay(RAY_SW, sq, -1, -1);
  }

  for (let sq1 = 0; sq1 < 64; sq1++) {
    const f1 = sq1 & 7;
    const r1 = sq1 >>> 3;
    for (let sq2 = 0; sq2 < 64; sq2++) {
      if (sq1 === sq2) continue;
      const f2 = sq2 & 7;
      const r2 = sq2 >>> 3;
      const df = f2 - f1;
      const dr = r2 - r1;
      if (df !== 0 && dr !== 0 && Math.abs(df) !== Math.abs(dr)) {
        continue;
      }

      const stepF = Math.sign(df);
      const stepR = Math.sign(dr);
      const pairIdx = (sq1 * 64 + sq2) * 2;

      let cf = f1 + stepF;
      let cr = r1 + stepR;
      while (cf !== f2 || cr !== r2) {
        const sq = (cr << 3) | cf;
        BETWEEN_BB[pairIdx] |= BIT_LO[sq];
        BETWEEN_BB[pairIdx + 1] |= BIT_HI[sq];
        cf += stepF;
        cr += stepR;
      }

      // Full line in both directions from sq1
      LINE_BB[pairIdx] |= BIT_LO[sq1];
      LINE_BB[pairIdx + 1] |= BIT_HI[sq1];
      for (const dir of [1, -1]) {
        let lf = f1 + stepF * dir;
        let lr = r1 + stepR * dir;
        while (lf >= 0 && lf < 8 && lr >= 0 && lr < 8) {
          const sq = (lr << 3) | lf;
          LINE_BB[pairIdx] |= BIT_LO[sq];
          LINE_BB[pairIdx + 1] |= BIT_HI[sq];
          lf += stepF * dir;
          lr += stepR * dir;
        }
      }
    }
  }
})();

export function writeRookAttacks(
  sq: Square,
  occLo: number,
  occHi: number,
  out: Uint32Array,
  outOffset = 0
): void {
  const idx = sq * 2;

  // North (positive ray)
  let lo = RAY_N[idx];
  let hi = RAY_N[idx + 1];
  let bLo = lo & occLo;
  let bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bLo !== 0 ? 31 - Math.clz32(bLo & -bLo) : 32 + (31 - Math.clz32(bHi & -bHi));
    const bi = blocker * 2;
    lo ^= RAY_N[bi];
    hi ^= RAY_N[bi + 1];
  }
  let resLo = lo;
  let resHi = hi;

  // East (positive ray)
  lo = RAY_E[idx];
  hi = RAY_E[idx + 1];
  bLo = lo & occLo;
  bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bLo !== 0 ? 31 - Math.clz32(bLo & -bLo) : 32 + (31 - Math.clz32(bHi & -bHi));
    const bi = blocker * 2;
    lo ^= RAY_E[bi];
    hi ^= RAY_E[bi + 1];
  }
  resLo |= lo;
  resHi |= hi;

  // South (negative ray)
  lo = RAY_S[idx];
  hi = RAY_S[idx + 1];
  bLo = lo & occLo;
  bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bHi !== 0 ? 63 - Math.clz32(bHi) : 31 - Math.clz32(bLo);
    const bi = blocker * 2;
    lo ^= RAY_S[bi];
    hi ^= RAY_S[bi + 1];
  }
  resLo |= lo;
  resHi |= hi;

  // West (negative ray)
  lo = RAY_W[idx];
  hi = RAY_W[idx + 1];
  bLo = lo & occLo;
  bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bHi !== 0 ? 63 - Math.clz32(bHi) : 31 - Math.clz32(bLo);
    const bi = blocker * 2;
    lo ^= RAY_W[bi];
    hi ^= RAY_W[bi + 1];
  }

  out[outOffset] = (resLo | lo) >>> 0;
  out[outOffset + 1] = (resHi | hi) >>> 0;
}

export function writeBishopAttacks(
  sq: Square,
  occLo: number,
  occHi: number,
  out: Uint32Array,
  outOffset = 0
): void {
  const idx = sq * 2;

  // North-East (positive ray)
  let lo = RAY_NE[idx];
  let hi = RAY_NE[idx + 1];
  let bLo = lo & occLo;
  let bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bLo !== 0 ? 31 - Math.clz32(bLo & -bLo) : 32 + (31 - Math.clz32(bHi & -bHi));
    const bi = blocker * 2;
    lo ^= RAY_NE[bi];
    hi ^= RAY_NE[bi + 1];
  }
  let resLo = lo;
  let resHi = hi;

  // North-West (positive ray)
  lo = RAY_NW[idx];
  hi = RAY_NW[idx + 1];
  bLo = lo & occLo;
  bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bLo !== 0 ? 31 - Math.clz32(bLo & -bLo) : 32 + (31 - Math.clz32(bHi & -bHi));
    const bi = blocker * 2;
    lo ^= RAY_NW[bi];
    hi ^= RAY_NW[bi + 1];
  }
  resLo |= lo;
  resHi |= hi;

  // South-East (negative ray)
  lo = RAY_SE[idx];
  hi = RAY_SE[idx + 1];
  bLo = lo & occLo;
  bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bHi !== 0 ? 63 - Math.clz32(bHi) : 31 - Math.clz32(bLo);
    const bi = blocker * 2;
    lo ^= RAY_SE[bi];
    hi ^= RAY_SE[bi + 1];
  }
  resLo |= lo;
  resHi |= hi;

  // South-West (negative ray)
  lo = RAY_SW[idx];
  hi = RAY_SW[idx + 1];
  bLo = lo & occLo;
  bHi = hi & occHi;
  if ((bLo | bHi) !== 0) {
    const blocker = bHi !== 0 ? 63 - Math.clz32(bHi) : 31 - Math.clz32(bLo);
    const bi = blocker * 2;
    lo ^= RAY_SW[bi];
    hi ^= RAY_SW[bi + 1];
  }

  out[outOffset] = (resLo | lo) >>> 0;
  out[outOffset + 1] = (resHi | hi) >>> 0;
}

export function writeQueenAttacks(
  sq: Square,
  occLo: number,
  occHi: number,
  out: Uint32Array,
  outOffset = 0
): void {
  writeRookAttacks(sq, occLo, occHi, out, outOffset);
  const rLo = out[outOffset];
  const rHi = out[outOffset + 1];
  writeBishopAttacks(sq, occLo, occHi, out, outOffset);
  out[outOffset] = (out[outOffset] | rLo) >>> 0;
  out[outOffset + 1] = (out[outOffset + 1] | rHi) >>> 0;
}

const SCRATCH_ATT = new Uint32Array(2);

export function isSquareAttackedWithOcc(
  board: Board,
  sq: Square,
  byColor: Color,
  occLo: number,
  occHi: number
): boolean {
  const idx = sq * 2;
  const pawnLookup = oppositeColor(byColor) * 128 + idx;
  const pIdx = makePiece(byColor, PAWN) * 2;
  if (
    ((PAWN_ATTACKS[pawnLookup] & board.pieces[pIdx]) |
      (PAWN_ATTACKS[pawnLookup + 1] & board.pieces[pIdx + 1])) !==
    0
  ) {
    return true;
  }

  const nIdx = makePiece(byColor, KNIGHT) * 2;
  if (
    ((KNIGHT_ATTACKS[idx] & board.pieces[nIdx]) |
      (KNIGHT_ATTACKS[idx + 1] & board.pieces[nIdx + 1])) !==
    0
  ) {
    return true;
  }

  const kIdx = makePiece(byColor, KING) * 2;
  if (
    ((KING_ATTACKS[idx] & board.pieces[kIdx]) |
      (KING_ATTACKS[idx + 1] & board.pieces[kIdx + 1])) !==
    0
  ) {
    return true;
  }

  const bIdx = makePiece(byColor, BISHOP) * 2;
  const qIdx = makePiece(byColor, QUEEN) * 2;
  const diagLo = board.pieces[bIdx] | board.pieces[qIdx];
  const diagHi = board.pieces[bIdx + 1] | board.pieces[qIdx + 1];
  if ((diagLo | diagHi) !== 0) {
    writeBishopAttacks(sq, occLo, occHi, SCRATCH_ATT, 0);
    if (((SCRATCH_ATT[0] & diagLo) | (SCRATCH_ATT[1] & diagHi)) !== 0) {
      return true;
    }
  }

  const rIdx = makePiece(byColor, ROOK) * 2;
  const orthoLo = board.pieces[rIdx] | board.pieces[qIdx];
  const orthoHi = board.pieces[rIdx + 1] | board.pieces[qIdx + 1];
  if ((orthoLo | orthoHi) !== 0) {
    writeRookAttacks(sq, occLo, occHi, SCRATCH_ATT, 0);
    if (((SCRATCH_ATT[0] & orthoLo) | (SCRATCH_ATT[1] & orthoHi)) !== 0) {
      return true;
    }
  }

  return false;
}

export function isSquareAttacked(board: Board, sq: Square, byColor: Color): boolean {
  return isSquareAttackedWithOcc(board, sq, byColor, board.occ[4], board.occ[5]);
}

export function isInCheck(board: Board, color: Color = board.sideToMove): boolean {
  const kSq = board.kingSquare(color);
  return kSq >= 0 && isSquareAttacked(board, kSq, oppositeColor(color));
}
