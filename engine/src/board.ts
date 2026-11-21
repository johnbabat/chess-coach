import { BIT_HI, BIT_LO, lsb64, popcount64 } from "./bitboard.js";
import {
  A1,
  A8,
  BISHOP,
  BLACK,
  CASTLE_ALL,
  CASTLE_BK,
  CASTLE_BQ,
  CASTLE_WK,
  CASTLE_WQ,
  Color,
  D1,
  D8,
  E1,
  E8,
  F1,
  F8,
  FLAG_CAPTURE,
  FLAG_DOUBLE_PAWN_PUSH,
  FLAG_EP_CAPTURE,
  FLAG_KING_CASTLE,
  FLAG_QUEEN_CASTLE,
  H1,
  H8,
  KING,
  KNIGHT,
  Move,
  NONE_PIECE,
  NO_SQUARE,
  PAWN,
  PieceCode,
  PieceType,
  QUEEN,
  ROOK,
  Square,
  WHITE,
  isPromotionMove,
  makePiece,
  moveFlags,
  moveFrom,
  moveTo,
  oppositeColor,
  pieceColorOf,
  promotionPieceType
} from "./types.js";

/** Castling right mask retained when a piece leaves or arrives on square sq */
export const CASTLING_MASK = new Uint8Array(64).fill(CASTLE_ALL);
CASTLING_MASK[A1] &= ~CASTLE_WQ;
CASTLING_MASK[E1] &= ~(CASTLE_WK | CASTLE_WQ);
CASTLING_MASK[H1] &= ~CASTLE_WK;
CASTLING_MASK[A8] &= ~CASTLE_BQ;
CASTLING_MASK[E8] &= ~(CASTLE_BK | CASTLE_BQ);
CASTLING_MASK[H8] &= ~CASTLE_BK;

// Deterministic 64-bit SplitMix64 PRNG for Zobrist position hashing (repetition detection)
const ZOBRIST_PIECE_LO = new Int32Array(12 * 64);
const ZOBRIST_PIECE_HI = new Int32Array(12 * 64);
const ZOBRIST_CASTLE_LO = new Int32Array(16);
const ZOBRIST_CASTLE_HI = new Int32Array(16);
const ZOBRIST_EP_LO = new Int32Array(8);
const ZOBRIST_EP_HI = new Int32Array(8);
let ZOBRIST_SIDE_LO = 0;
let ZOBRIST_SIDE_HI = 0;

(function initZobristKeys() {
  let state = 0x9e3779b97f4a7c15n;
  const mask64 = 0xffff_ffff_ffff_ffffn;
  const next64 = (): [number, number] => {
    state = (state + 0x9e3779b97f4a7c15n) & mask64;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & mask64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & mask64;
    z = (z ^ (z >> 31n)) & mask64;
    return [Number(z & 0xffff_ffffn) | 0, Number((z >> 32n) & 0xffff_ffffn) | 0];
  };

  for (let i = 0; i < 12 * 64; i++) {
    const [lo, hi] = next64();
    ZOBRIST_PIECE_LO[i] = lo;
    ZOBRIST_PIECE_HI[i] = hi;
  }
  for (let i = 0; i < 16; i++) {
    const [lo, hi] = next64();
    ZOBRIST_CASTLE_LO[i] = lo;
    ZOBRIST_CASTLE_HI[i] = hi;
  }
  for (let i = 0; i < 8; i++) {
    const [lo, hi] = next64();
    ZOBRIST_EP_LO[i] = lo;
    ZOBRIST_EP_HI[i] = hi;
  }
  [ZOBRIST_SIDE_LO, ZOBRIST_SIDE_HI] = next64();
})();

const INITIAL_STACK_CAPACITY = 2048;

export class Board {
  /** 12 piece bitboards x 2 words [lo, hi] */
  readonly pieces = new Uint32Array(24);
  /** Occupancy bitboards: [0,1]=WHITE, [2,3]=BLACK, [4,5]=ALL */
  readonly occ = new Uint32Array(6);
  /** 64-square mailbox storing PieceCode (0..11) or NONE_PIECE (-1) */
  readonly mailbox = new Int8Array(64);

  sideToMove: Color = WHITE;
  castlingRights = 0;
  enPassantSquare: Square = NO_SQUARE;
  halfmoveClock = 0;
  fullmoveNumber = 1;

  hashLo = 0;
  hashHi = 0;

  ply = 0;
  private stackCap = INITIAL_STACK_CAPACITY;
  private undoMoveArr = new Uint32Array(INITIAL_STACK_CAPACITY);
  private undoCapturedArr = new Int8Array(INITIAL_STACK_CAPACITY);
  private undoCastlingArr = new Uint8Array(INITIAL_STACK_CAPACITY);
  private undoEpArr = new Int8Array(INITIAL_STACK_CAPACITY);
  private undoHalfmoveArr = new Uint16Array(INITIAL_STACK_CAPACITY);
  private hashHistoryLo = new Int32Array(INITIAL_STACK_CAPACITY + 1);
  private hashHistoryHi = new Int32Array(INITIAL_STACK_CAPACITY + 1);

  constructor() {
    this.clear();
  }

  clear(): void {
    this.pieces.fill(0);
    this.occ.fill(0);
    this.mailbox.fill(NONE_PIECE);
    this.sideToMove = WHITE;
    this.castlingRights = 0;
    this.enPassantSquare = NO_SQUARE;
    this.halfmoveClock = 0;
    this.fullmoveNumber = 1;
    this.ply = 0;
    this.hashLo = 0;
    this.hashHi = 0;
    this.hashHistoryLo[0] = 0;
    this.hashHistoryHi[0] = 0;
  }

  clone(): Board {
    const copy = new Board();
    copy.pieces.set(this.pieces);
    copy.occ.set(this.occ);
    copy.mailbox.set(this.mailbox);
    copy.sideToMove = this.sideToMove;
    copy.castlingRights = this.castlingRights;
    copy.enPassantSquare = this.enPassantSquare;
    copy.halfmoveClock = this.halfmoveClock;
    copy.fullmoveNumber = this.fullmoveNumber;
    copy.hashLo = this.hashLo;
    copy.hashHi = this.hashHi;
    copy.ply = this.ply;
    copy.ensureCapacity(this.ply + 1);
    copy.undoMoveArr.set(this.undoMoveArr.subarray(0, this.ply));
    copy.undoCapturedArr.set(this.undoCapturedArr.subarray(0, this.ply));
    copy.undoCastlingArr.set(this.undoCastlingArr.subarray(0, this.ply));
    copy.undoEpArr.set(this.undoEpArr.subarray(0, this.ply));
    copy.undoHalfmoveArr.set(this.undoHalfmoveArr.subarray(0, this.ply));
    copy.hashHistoryLo.set(this.hashHistoryLo.subarray(0, this.ply + 1));
    copy.hashHistoryHi.set(this.hashHistoryHi.subarray(0, this.ply + 1));
    return copy;
  }

  private ensureCapacity(requiredPlies: number): void {
    if (requiredPlies < this.stackCap) {
      return;
    }
    const newCap = Math.max(this.stackCap * 2, requiredPlies + 64);

    const nextMove = new Uint32Array(newCap);
    nextMove.set(this.undoMoveArr);
    this.undoMoveArr = nextMove;

    const nextCap = new Int8Array(newCap);
    nextCap.set(this.undoCapturedArr);
    this.undoCapturedArr = nextCap;

    const nextCastle = new Uint8Array(newCap);
    nextCastle.set(this.undoCastlingArr);
    this.undoCastlingArr = nextCastle;

    const nextEp = new Int8Array(newCap);
    nextEp.set(this.undoEpArr);
    this.undoEpArr = nextEp;

    const nextHalf = new Uint16Array(newCap);
    nextHalf.set(this.undoHalfmoveArr);
    this.undoHalfmoveArr = nextHalf;

    const nextHashLo = new Int32Array(newCap + 1);
    nextHashLo.set(this.hashHistoryLo);
    this.hashHistoryLo = nextHashLo;

    const nextHashHi = new Int32Array(newCap + 1);
    nextHashHi.set(this.hashHistoryHi);
    this.hashHistoryHi = nextHashHi;

    this.stackCap = newCap;
  }

  putPiece(piece: PieceCode, sq: Square): void {
    const lo = BIT_LO[sq];
    const hi = BIT_HI[sq];
    const pIdx = piece * 2;
    const cIdx = pieceColorOf(piece) * 2;

    this.pieces[pIdx] |= lo;
    this.pieces[pIdx + 1] |= hi;
    this.occ[cIdx] |= lo;
    this.occ[cIdx + 1] |= hi;
    this.occ[4] |= lo;
    this.occ[5] |= hi;
    this.mailbox[sq] = piece;

    const zIdx = piece * 64 + sq;
    this.hashLo ^= ZOBRIST_PIECE_LO[zIdx];
    this.hashHi ^= ZOBRIST_PIECE_HI[zIdx];
  }

  removePiece(piece: PieceCode, sq: Square): void {
    const notLo = ~BIT_LO[sq];
    const notHi = ~BIT_HI[sq];
    const pIdx = piece * 2;
    const cIdx = pieceColorOf(piece) * 2;

    this.pieces[pIdx] &= notLo;
    this.pieces[pIdx + 1] &= notHi;
    this.occ[cIdx] &= notLo;
    this.occ[cIdx + 1] &= notHi;
    this.occ[4] &= notLo;
    this.occ[5] &= notHi;
    this.mailbox[sq] = NONE_PIECE;

    const zIdx = piece * 64 + sq;
    this.hashLo ^= ZOBRIST_PIECE_LO[zIdx];
    this.hashHi ^= ZOBRIST_PIECE_HI[zIdx];
  }

  movePiece(piece: PieceCode, from: Square, to: Square): void {
    const toggleLo = BIT_LO[from] | BIT_LO[to];
    const toggleHi = BIT_HI[from] | BIT_HI[to];
    const pIdx = piece * 2;
    const cIdx = pieceColorOf(piece) * 2;

    this.pieces[pIdx] ^= toggleLo;
    this.pieces[pIdx + 1] ^= toggleHi;
    this.occ[cIdx] ^= toggleLo;
    this.occ[cIdx + 1] ^= toggleHi;
    this.occ[4] ^= toggleLo;
    this.occ[5] ^= toggleHi;

    this.mailbox[from] = NONE_PIECE;
    this.mailbox[to] = piece;

    const zFrom = piece * 64 + from;
    const zTo = piece * 64 + to;
    this.hashLo ^= ZOBRIST_PIECE_LO[zFrom] ^ ZOBRIST_PIECE_LO[zTo];
    this.hashHi ^= ZOBRIST_PIECE_HI[zFrom] ^ ZOBRIST_PIECE_HI[zTo];
  }

  recomputeHash(): void {
    let lo = 0;
    let hi = 0;
    for (let sq = 0; sq < 64; sq++) {
      const piece = this.mailbox[sq];
      if (piece !== NONE_PIECE) {
        const zIdx = piece * 64 + sq;
        lo ^= ZOBRIST_PIECE_LO[zIdx];
        hi ^= ZOBRIST_PIECE_HI[zIdx];
      }
    }
    lo ^= ZOBRIST_CASTLE_LO[this.castlingRights];
    hi ^= ZOBRIST_CASTLE_HI[this.castlingRights];
    if (this.enPassantSquare !== NO_SQUARE) {
      const epFile = this.enPassantSquare & 7;
      lo ^= ZOBRIST_EP_LO[epFile];
      hi ^= ZOBRIST_EP_HI[epFile];
    }
    if (this.sideToMove === BLACK) {
      lo ^= ZOBRIST_SIDE_LO;
      hi ^= ZOBRIST_SIDE_HI;
    }
    this.hashLo = lo;
    this.hashHi = hi;
    this.hashHistoryLo[this.ply] = lo;
    this.hashHistoryHi[this.ply] = hi;
  }

  pieceAt(sq: Square): PieceCode | typeof NONE_PIECE {
    return this.mailbox[sq] as PieceCode | typeof NONE_PIECE;
  }

  kingSquare(color: Color): Square {
    const idx = makePiece(color, KING) * 2;
    return lsb64(this.pieces[idx], this.pieces[idx + 1]);
  }

  makeMove(move: Move): void {
    this.ensureCapacity(this.ply + 1);
    const p = this.ply;

    const from = moveFrom(move);
    const to = moveTo(move);
    const flags = moveFlags(move);
    const us = this.sideToMove;
    const them = oppositeColor(us);
    const movedPiece = this.mailbox[from] as PieceCode;

    // Save undo state
    this.undoMoveArr[p] = move;
    this.undoCastlingArr[p] = this.castlingRights;
    this.undoEpArr[p] = this.enPassantSquare;
    this.undoHalfmoveArr[p] = this.halfmoveClock;

    // Clear old EP hash
    if (this.enPassantSquare !== NO_SQUARE) {
      const oldEpFile = this.enPassantSquare & 7;
      this.hashLo ^= ZOBRIST_EP_LO[oldEpFile];
      this.hashHi ^= ZOBRIST_EP_HI[oldEpFile];
      this.enPassantSquare = NO_SQUARE;
    }

    // Handle capture
    let capturedPiece: number = NONE_PIECE;
    if (flags === FLAG_EP_CAPTURE) {
      const capSq = us === WHITE ? to - 8 : to + 8;
      capturedPiece = makePiece(them, PAWN);
      this.removePiece(capturedPiece as PieceCode, capSq);
    } else if ((flags & FLAG_CAPTURE) !== 0) {
      capturedPiece = this.mailbox[to];
      if (capturedPiece !== NONE_PIECE) {
        this.removePiece(capturedPiece as PieceCode, to);
      }
    }
    this.undoCapturedArr[p] = capturedPiece;

    // Move or promote piece
    if (isPromotionMove(move)) {
      const promoType = promotionPieceType(move) as PieceType;
      this.removePiece(movedPiece, from);
      this.putPiece(makePiece(us, promoType), to);
    } else {
      this.movePiece(movedPiece, from, to);

      if (flags === FLAG_DOUBLE_PAWN_PUSH) {
        const epSq = us === WHITE ? from + 8 : from - 8;
        this.enPassantSquare = epSq;
        const epFile = epSq & 7;
        this.hashLo ^= ZOBRIST_EP_LO[epFile];
        this.hashHi ^= ZOBRIST_EP_HI[epFile];
      } else if (flags === FLAG_KING_CASTLE) {
        const rook = makePiece(us, ROOK);
        if (us === WHITE) {
          this.movePiece(rook, H1, F1);
        } else {
          this.movePiece(rook, H8, F8);
        }
      } else if (flags === FLAG_QUEEN_CASTLE) {
        const rook = makePiece(us, ROOK);
        if (us === WHITE) {
          this.movePiece(rook, A1, D1);
        } else {
          this.movePiece(rook, A8, D8);
        }
      }
    }

    // Update halfmove clock
    const isPawnMove = movedPiece === makePiece(us, PAWN);
    if (isPawnMove || capturedPiece !== NONE_PIECE) {
      this.halfmoveClock = 0;
    } else {
      this.halfmoveClock++;
    }

    // Update castling rights
    const oldCastling = this.castlingRights;
    const newCastling = oldCastling & CASTLING_MASK[from] & CASTLING_MASK[to];
    if (newCastling !== oldCastling) {
      this.hashLo ^= ZOBRIST_CASTLE_LO[oldCastling] ^ ZOBRIST_CASTLE_LO[newCastling];
      this.hashHi ^= ZOBRIST_CASTLE_HI[oldCastling] ^ ZOBRIST_CASTLE_HI[newCastling];
      this.castlingRights = newCastling;
    }

    // Flip side to move
    this.sideToMove = them;
    this.hashLo ^= ZOBRIST_SIDE_LO;
    this.hashHi ^= ZOBRIST_SIDE_HI;
    if (us === BLACK) {
      this.fullmoveNumber++;
    }

    this.ply = p + 1;
    this.hashHistoryLo[this.ply] = this.hashLo;
    this.hashHistoryHi[this.ply] = this.hashHi;
  }

  unmakeMove(): Move {
    if (this.ply === 0) {
      throw new Error("Cannot unmakeMove at ply 0");
    }
    this.ply--;
    const p = this.ply;

    const us = oppositeColor(this.sideToMove);
    this.sideToMove = us;
    if (us === BLACK) {
      this.fullmoveNumber--;
    }

    const move = this.undoMoveArr[p];
    const captured = this.undoCapturedArr[p];
    const from = moveFrom(move);
    const to = moveTo(move);
    const flags = moveFlags(move);

    if (isPromotionMove(move)) {
      const promoPiece = this.mailbox[to] as PieceCode;
      this.removePiece(promoPiece, to);
      this.putPiece(makePiece(us, PAWN), from);
    } else {
      const movedPiece = this.mailbox[to] as PieceCode;
      this.movePiece(movedPiece, to, from);

      if (flags === FLAG_KING_CASTLE) {
        const rook = makePiece(us, ROOK);
        if (us === WHITE) {
          this.movePiece(rook, F1, H1);
        } else {
          this.movePiece(rook, F8, H8);
        }
      } else if (flags === FLAG_QUEEN_CASTLE) {
        const rook = makePiece(us, ROOK);
        if (us === WHITE) {
          this.movePiece(rook, D1, A1);
        } else {
          this.movePiece(rook, D8, A8);
        }
      }
    }

    if (flags === FLAG_EP_CAPTURE) {
      const capSq = us === WHITE ? to - 8 : to + 8;
      this.putPiece(captured as PieceCode, capSq);
    } else if (captured !== NONE_PIECE) {
      this.putPiece(captured as PieceCode, to);
    }

    this.castlingRights = this.undoCastlingArr[p];
    this.enPassantSquare = this.undoEpArr[p];
    this.halfmoveClock = this.undoHalfmoveArr[p];
    this.hashLo = this.hashHistoryLo[p];
    this.hashHi = this.hashHistoryHi[p];

    return move;
  }

  isFiftyMoveDraw(): boolean {
    return this.halfmoveClock >= 100;
  }

  isThreefoldRepetition(): boolean {
    const end = Math.max(0, this.ply - this.halfmoveClock);
    let count = 1;
    for (let i = this.ply - 2; i >= end; i -= 2) {
      if (this.hashHistoryLo[i] === this.hashLo && this.hashHistoryHi[i] === this.hashHi) {
        count++;
        if (count >= 3) {
          return true;
        }
      }
    }
    return false;
  }

  isInsufficientMaterial(): boolean {
    const wp = makePiece(WHITE, PAWN) * 2;
    const bp = makePiece(BLACK, PAWN) * 2;
    const wr = makePiece(WHITE, ROOK) * 2;
    const br = makePiece(BLACK, ROOK) * 2;
    const wq = makePiece(WHITE, QUEEN) * 2;
    const bq = makePiece(BLACK, QUEEN) * 2;

    if (
      (this.pieces[wp] | this.pieces[wp + 1]) !== 0 ||
      (this.pieces[bp] | this.pieces[bp + 1]) !== 0 ||
      (this.pieces[wr] | this.pieces[wr + 1]) !== 0 ||
      (this.pieces[br] | this.pieces[br + 1]) !== 0 ||
      (this.pieces[wq] | this.pieces[wq + 1]) !== 0 ||
      (this.pieces[bq] | this.pieces[bq + 1]) !== 0
    ) {
      return false;
    }

    const wnIdx = makePiece(WHITE, KNIGHT) * 2;
    const bnIdx = makePiece(BLACK, KNIGHT) * 2;
    const wbIdx = makePiece(WHITE, BISHOP) * 2;
    const bbIdx = makePiece(BLACK, BISHOP) * 2;

    const wn = popcount64(this.pieces[wnIdx], this.pieces[wnIdx + 1]);
    const bn = popcount64(this.pieces[bnIdx], this.pieces[bnIdx + 1]);
    const wb = popcount64(this.pieces[wbIdx], this.pieces[wbIdx + 1]);
    const bb = popcount64(this.pieces[bbIdx], this.pieces[bbIdx + 1]);

    const totalMinors = wn + bn + wb + bb;
    if (totalMinors <= 1) {
      return true;
    }
    if (wn === 0 && bn === 0 && wb === 1 && bb === 1) {
      const sqW = lsb64(this.pieces[wbIdx], this.pieces[wbIdx + 1]);
      const sqB = lsb64(this.pieces[bbIdx], this.pieces[bbIdx + 1]);
      const colorW = (sqW ^ (sqW >>> 3)) & 1;
      const colorB = (sqB ^ (sqB >>> 3)) & 1;
      return colorW === colorB;
    }
    return false;
  }

  /** Helper to push external history hashes (used when loading non-root history or checking repetition) */
  getHashPair(): [number, number] {
    return [this.hashLo >>> 0, this.hashHi >>> 0];
  }
}
