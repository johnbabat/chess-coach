import { Square, squareToString } from "./types.js";

/**
 * 64-bit bitboards represented as two 32-bit unsigned words (lo: squares 0..31, hi: squares 32..63)
 * stored in flat TypedArrays for zero-allocation V8 SMI bitwise operations.
 */

export const BIT_LO = new Uint32Array(64);
export const BIT_HI = new Uint32Array(64);

/** 8 files x 2 words [lo, hi] */
export const FILE_MASKS = new Uint32Array(16);
/** 8 ranks x 2 words [lo, hi] */
export const RANK_MASKS = new Uint32Array(16);

export const ALL_SQUARES_MASK = 0xffffffff;

for (let sq = 0; sq < 64; sq++) {
  if (sq < 32) {
    BIT_LO[sq] = (1 << sq) >>> 0;
  } else {
    BIT_HI[sq] = (1 << (sq - 32)) >>> 0;
  }

  const file = sq & 7;
  const rank = sq >>> 3;
  FILE_MASKS[file * 2] |= BIT_LO[sq];
  FILE_MASKS[file * 2 + 1] |= BIT_HI[sq];
  RANK_MASKS[rank * 2] |= BIT_LO[sq];
  RANK_MASKS[rank * 2 + 1] |= BIT_HI[sq];
}

export const NOT_FILE_A_LO = ~FILE_MASKS[0];
export const NOT_FILE_A_HI = ~FILE_MASKS[1];
export const NOT_FILE_H_LO = ~FILE_MASKS[14];
export const NOT_FILE_H_HI = ~FILE_MASKS[15];

export function popcount32(v: number): number {
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

export function popcount64(lo: number, hi: number): number {
  return popcount32(lo) + popcount32(hi);
}

export function lsb64(lo: number, hi: number): Square {
  if (lo !== 0) {
    return 31 - Math.clz32(lo & -lo);
  }
  if (hi !== 0) {
    return 32 + (31 - Math.clz32(hi & -hi));
  }
  return -1;
}

export function msb64(lo: number, hi: number): Square {
  if (hi !== 0) {
    return 63 - Math.clz32(hi);
  }
  if (lo !== 0) {
    return 31 - Math.clz32(lo);
  }
  return -1;
}

export function hasBit(lo: number, hi: number, sq: Square): boolean {
  return ((lo & BIT_LO[sq]) | (hi & BIT_HI[sq])) !== 0;
}

export function forEachBit(lo: number, hi: number, visitor: (sq: Square) => void): void {
  let w = lo | 0;
  while (w !== 0) {
    const lsb = w & -w;
    visitor(31 - Math.clz32(lsb));
    w ^= lsb;
  }
  w = hi | 0;
  while (w !== 0) {
    const lsb = w & -w;
    visitor(32 + (31 - Math.clz32(lsb)));
    w ^= lsb;
  }
}

export function bitboardToBigInt(lo: number, hi: number): bigint {
  return BigInt(lo >>> 0) | (BigInt(hi >>> 0) << 32n);
}

export function bigIntToWords(value: bigint): [number, number] {
  const masked = value & 0xffff_ffff_ffff_ffffn;
  const lo = Number(masked & 0xffff_ffffn);
  const hi = Number((masked >> 32n) & 0xffff_ffffn);
  return [lo, hi];
}

export function formatBitboard(lo: number, hi: number): string {
  const lines: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = `${rank + 1} `;
    for (let file = 0; file < 8; file++) {
      const sq = (rank << 3) | file;
      row += hasBit(lo, hi, sq) ? " 1" : " .";
    }
    lines.push(row);
  }
  lines.push("   a b c d e f g h");
  return lines.join("\n");
}

export function bitboardSquares(lo: number, hi: number): string[] {
  const out: string[] = [];
  forEachBit(lo, hi, (sq) => out.push(squareToString(sq)));
  return out;
}
