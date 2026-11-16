export const WHITE = 0 as const;
export const BLACK = 1 as const;
export type Color = typeof WHITE | typeof BLACK;

export const PAWN = 0 as const;
export const KNIGHT = 1 as const;
export const BISHOP = 2 as const;
export const ROOK = 3 as const;
export const QUEEN = 4 as const;
export const KING = 5 as const;
export const NONE_PIECE = -1 as const;

export type PieceType =
  | typeof PAWN
  | typeof KNIGHT
  | typeof BISHOP
  | typeof ROOK
  | typeof QUEEN
  | typeof KING;

export type PieceCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type Square = number; // 0..63 (a1=0 .. h8=63)
export const NO_SQUARE = -1;

// Key square constants in LERF (a1=0 .. h8=63)
export const A1 = 0;
export const B1 = 1;
export const C1 = 2;
export const D1 = 3;
export const E1 = 4;
export const F1 = 5;
export const G1 = 6;
export const H1 = 7;

export const A8 = 56;
export const B8 = 57;
export const C8 = 58;
export const D8 = 59;
export const E8 = 60;
export const F8 = 61;
export const G8 = 62;
export const H8 = 63;

export const CASTLE_WK = 1;
export const CASTLE_WQ = 2;
export const CASTLE_BK = 4;
export const CASTLE_BQ = 8;
export const CASTLE_ALL = 15;

/**
 * Packed 32-bit move layout:
 * - bits  0..5 : from square (0..63)
 * - bits  6..11: to square (0..63)
 * - bits 12..15: move flags (0..15)
 */
export type Move = number;

export const FLAG_QUIET = 0;
export const FLAG_DOUBLE_PAWN_PUSH = 1;
export const FLAG_KING_CASTLE = 2;
export const FLAG_QUEEN_CASTLE = 3;
export const FLAG_CAPTURE = 4;
export const FLAG_EP_CAPTURE = 5;
export const FLAG_PROMO_N = 8;
export const FLAG_PROMO_B = 9;
export const FLAG_PROMO_R = 10;
export const FLAG_PROMO_Q = 11;
export const FLAG_PROMO_CAP_N = 12;
export const FLAG_PROMO_CAP_B = 13;
export const FLAG_PROMO_CAP_R = 14;
export const FLAG_PROMO_CAP_Q = 15;

export type PromotionChar = "n" | "b" | "r" | "q";

export const FILES = "abcdefgh";
export const RANKS = "12345678";
const PIECE_CHARS = "PNBRQKpnbrqk";

export function oppositeColor(color: Color): Color {
  return (color ^ 1) as Color;
}

export function squareIndex(file: number, rank: number): Square {
  return (rank << 3) | file;
}

export function fileOf(sq: Square): number {
  return sq & 7;
}

export function rankOf(sq: Square): number {
  return sq >>> 3;
}

export function squareToString(sq: Square): string {
  if (sq < 0 || sq > 63) {
    return "-";
  }
  return FILES[sq & 7] + RANKS[sq >>> 3];
}

export function parseSquare(coord: string): Square | null {
  if (coord.length !== 2) {
    return null;
  }
  const file = coord.charCodeAt(0) - 97; // 'a'
  const rank = coord.charCodeAt(1) - 49; // '1'
  if (file < 0 || file > 7 || rank < 0 || rank > 7) {
    return null;
  }
  return (rank << 3) | file;
}

export function makePiece(color: Color, pieceType: PieceType): PieceCode {
  return (color * 6 + pieceType) as PieceCode;
}

export function pieceColorOf(piece: PieceCode): Color {
  return (piece >= 6 ? BLACK : WHITE) as Color;
}

export function pieceTypeOf(piece: PieceCode): PieceType {
  return (piece >= 6 ? piece - 6 : piece) as PieceType;
}

export function pieceToChar(piece: PieceCode): string {
  return PIECE_CHARS[piece];
}

export function charToPiece(ch: string): PieceCode | null {
  const idx = PIECE_CHARS.indexOf(ch);
  return idx >= 0 ? (idx as PieceCode) : null;
}

export function encodeMove(from: Square, to: Square, flags: number): Move {
  return (from & 0x3f) | ((to & 0x3f) << 6) | ((flags & 0x0f) << 12);
}

export function moveFrom(move: Move): Square {
  return move & 0x3f;
}

export function moveTo(move: Move): Square {
  return (move >>> 6) & 0x3f;
}

export function moveFlags(move: Move): number {
  return (move >>> 12) & 0x0f;
}

export function isCaptureMove(move: Move): boolean {
  return ((move >>> 12) & 4) !== 0;
}

export function isPromotionMove(move: Move): boolean {
  return ((move >>> 12) & 8) !== 0;
}

export function isEnPassantMove(move: Move): boolean {
  return ((move >>> 12) & 0x0f) === FLAG_EP_CAPTURE;
}

export function isCastleMove(move: Move): boolean {
  const f = (move >>> 12) & 0x0f;
  return f === FLAG_KING_CASTLE || f === FLAG_QUEEN_CASTLE;
}

export function isDoublePushMove(move: Move): boolean {
  return ((move >>> 12) & 0x0f) === FLAG_DOUBLE_PAWN_PUSH;
}

export function promotionPieceType(move: Move): PieceType | null {
  const f = (move >>> 12) & 0x0f;
  if ((f & 8) === 0) {
    return null;
  }
  return (KNIGHT + (f & 3)) as PieceType;
}

export function promotionCharOf(move: Move): PromotionChar | undefined {
  const pt = promotionPieceType(move);
  switch (pt) {
    case KNIGHT:
      return "n";
    case BISHOP:
      return "b";
    case ROOK:
      return "r";
    case QUEEN:
      return "q";
    default:
      return undefined;
  }
}

export function moveToUci(move: Move): string {
  const promo = promotionCharOf(move) ?? "";
  return squareToString(moveFrom(move)) + squareToString(moveTo(move)) + promo;
}
