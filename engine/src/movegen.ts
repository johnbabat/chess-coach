import {
  BETWEEN_BB,
  KING_ATTACKS,
  KNIGHT_ATTACKS,
  LINE_BB,
  PAWN_ATTACKS,
  isSquareAttacked,
  isSquareAttackedWithOcc,
  writeBishopAttacks,
  writeQueenAttacks,
  writeRookAttacks
} from "./attacks.js";
import { BIT_HI, BIT_LO, lsb64, popcount64 } from "./bitboard.js";
import { Board } from "./board.js";
import {
  B1,
  B8,
  BISHOP,
  BLACK,
  C1,
  C8,
  CASTLE_BK,
  CASTLE_BQ,
  CASTLE_WK,
  CASTLE_WQ,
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
  FLAG_PROMO_B,
  FLAG_PROMO_CAP_B,
  FLAG_PROMO_CAP_N,
  FLAG_PROMO_CAP_Q,
  FLAG_PROMO_CAP_R,
  FLAG_PROMO_N,
  FLAG_PROMO_Q,
  FLAG_PROMO_R,
  FLAG_QUEEN_CASTLE,
  FLAG_QUIET,
  G1,
  G8,
  KNIGHT,
  Move,
  NONE_PIECE,
  NO_SQUARE,
  PAWN,
  QUEEN,
  ROOK,
  Square,
  WHITE,
  encodeMove,
  makePiece,
  oppositeColor
} from "./types.js";

const PIN_MASK_LO = new Uint32Array(64);
const PIN_MASK_HI = new Uint32Array(64);
const TMP_ATT = new Uint32Array(2);
const TMP_LEGAL_BUF = new Uint32Array(256);

export const MAX_MOVES_PER_POS = 256;

function emitMovesFromMask(
  from: Square,
  maskLo: number,
  maskHi: number,
  occThemLo: number,
  occThemHi: number,
  out: Uint32Array,
  idx: number
): number {
  let w = maskLo | 0;
  while (w !== 0) {
    const lsb = w & -w;
    const to = 31 - Math.clz32(lsb);
    const flag = (occThemLo & BIT_LO[to]) !== 0 ? FLAG_CAPTURE : FLAG_QUIET;
    out[idx++] = encodeMove(from, to, flag);
    w ^= lsb;
  }
  w = maskHi | 0;
  while (w !== 0) {
    const lsb = w & -w;
    const to = 32 + (31 - Math.clz32(lsb));
    const flag = (occThemHi & BIT_HI[to]) !== 0 ? FLAG_CAPTURE : FLAG_QUIET;
    out[idx++] = encodeMove(from, to, flag);
    w ^= lsb;
  }
  return idx;
}

function emitQuietPromotions(from: Square, to: Square, out: Uint32Array, idx: number): number {
  out[idx++] = encodeMove(from, to, FLAG_PROMO_Q);
  out[idx++] = encodeMove(from, to, FLAG_PROMO_R);
  out[idx++] = encodeMove(from, to, FLAG_PROMO_B);
  out[idx++] = encodeMove(from, to, FLAG_PROMO_N);
  return idx;
}

function emitCapturePromotions(from: Square, to: Square, out: Uint32Array, idx: number): number {
  out[idx++] = encodeMove(from, to, FLAG_PROMO_CAP_Q);
  out[idx++] = encodeMove(from, to, FLAG_PROMO_CAP_R);
  out[idx++] = encodeMove(from, to, FLAG_PROMO_CAP_B);
  out[idx++] = encodeMove(from, to, FLAG_PROMO_CAP_N);
  return idx;
}

export function generateLegalMoves(board: Board, out: Uint32Array, offset = 0): number {
  let idx = offset;
  const us = board.sideToMove;
  const them = oppositeColor(us);

  const occUsLo = board.occ[us * 2];
  const occUsHi = board.occ[us * 2 + 1];
  const occThemLo = board.occ[them * 2];
  const occThemHi = board.occ[them * 2 + 1];
  const occAllLo = board.occ[4];
  const occAllHi = board.occ[5];

  const kSq = board.kingSquare(us);
  if (kSq < 0) {
    return 0;
  }

  const themPawnIdx = makePiece(them, PAWN) * 2;
  const themKnightIdx = makePiece(them, KNIGHT) * 2;
  const themBishopIdx = makePiece(them, BISHOP) * 2;
  const themRookIdx = makePiece(them, ROOK) * 2;
  const themQueenIdx = makePiece(them, QUEEN) * 2;

  const diagAttackersLo = board.pieces[themBishopIdx] | board.pieces[themQueenIdx];
  const diagAttackersHi = board.pieces[themBishopIdx + 1] | board.pieces[themQueenIdx + 1];
  const orthoAttackersLo = board.pieces[themRookIdx] | board.pieces[themQueenIdx];
  const orthoAttackersHi = board.pieces[themRookIdx + 1] | board.pieces[themQueenIdx + 1];

  // Find all enemy pieces currently checking our king
  const pawnLookup = us * 128 + kSq * 2;
  let checkersLo = PAWN_ATTACKS[pawnLookup] & board.pieces[themPawnIdx];
  let checkersHi = PAWN_ATTACKS[pawnLookup + 1] & board.pieces[themPawnIdx + 1];

  checkersLo |= KNIGHT_ATTACKS[kSq * 2] & board.pieces[themKnightIdx];
  checkersHi |= KNIGHT_ATTACKS[kSq * 2 + 1] & board.pieces[themKnightIdx + 1];

  writeBishopAttacks(kSq, occAllLo, occAllHi, TMP_ATT, 0);
  checkersLo |= TMP_ATT[0] & diagAttackersLo;
  checkersHi |= TMP_ATT[1] & diagAttackersHi;

  writeRookAttacks(kSq, occAllLo, occAllHi, TMP_ATT, 0);
  checkersLo |= TMP_ATT[0] & orthoAttackersLo;
  checkersHi |= TMP_ATT[1] & orthoAttackersHi;

  const numCheckers = popcount64(checkersLo, checkersHi);

  // 1. King moves (excluding our own king from occupancy so slider rays pass through)
  const occNoKingLo = occAllLo ^ BIT_LO[kSq];
  const occNoKingHi = occAllHi ^ BIT_HI[kSq];
  const kingTargetsLo = KING_ATTACKS[kSq * 2] & ~occUsLo;
  const kingTargetsHi = KING_ATTACKS[kSq * 2 + 1] & ~occUsHi;

  let w = kingTargetsLo | 0;
  while (w !== 0) {
    const lsb = w & -w;
    const to = 31 - Math.clz32(lsb);
    if (!isSquareAttackedWithOcc(board, to, them, occNoKingLo, occNoKingHi)) {
      const flag = (occThemLo & BIT_LO[to]) !== 0 ? FLAG_CAPTURE : FLAG_QUIET;
      out[idx++] = encodeMove(kSq, to, flag);
    }
    w ^= lsb;
  }
  w = kingTargetsHi | 0;
  while (w !== 0) {
    const lsb = w & -w;
    const to = 32 + (31 - Math.clz32(lsb));
    if (!isSquareAttackedWithOcc(board, to, them, occNoKingLo, occNoKingHi)) {
      const flag = (occThemHi & BIT_HI[to]) !== 0 ? FLAG_CAPTURE : FLAG_QUIET;
      out[idx++] = encodeMove(kSq, to, flag);
    }
    w ^= lsb;
  }

  // 2. Double check: only king moves are legal
  if (numCheckers >= 2) {
    return idx - offset;
  }

  // 3. Check evasion mask
  let checkMaskLo = 0xffffffff;
  let checkMaskHi = 0xffffffff;
  let checkerSq = -1;
  if (numCheckers === 1) {
    checkerSq = lsb64(checkersLo, checkersHi);
    const pairIdx = (kSq * 64 + checkerSq) * 2;
    checkMaskLo = BIT_LO[checkerSq] | BETWEEN_BB[pairIdx];
    checkMaskHi = BIT_HI[checkerSq] | BETWEEN_BB[pairIdx + 1];
  }

  // 4. Pin masks
  let pinnedLo = 0;
  let pinnedHi = 0;

  writeBishopAttacks(kSq, occThemLo, occThemHi, TMP_ATT, 0);
  let pinnersLo = TMP_ATT[0] & diagAttackersLo;
  let pinnersHi = TMP_ATT[1] & diagAttackersHi;

  writeRookAttacks(kSq, occThemLo, occThemHi, TMP_ATT, 0);
  pinnersLo |= TMP_ATT[0] & orthoAttackersLo;
  pinnersHi |= TMP_ATT[1] & orthoAttackersHi;

  const markPins = (pLo: number, pHi: number): void => {
    let pw = pLo | 0;
    while (pw !== 0) {
      const lsb = pw & -pw;
      const s = 31 - Math.clz32(lsb);
      const pairIdx = (kSq * 64 + s) * 2;
      const bLo = BETWEEN_BB[pairIdx] & occUsLo;
      const bHi = BETWEEN_BB[pairIdx + 1] & occUsHi;
      if (popcount64(bLo, bHi) === 1) {
        const pSq = lsb64(bLo, bHi);
        pinnedLo |= BIT_LO[pSq];
        pinnedHi |= BIT_HI[pSq];
        PIN_MASK_LO[pSq] = LINE_BB[pairIdx];
        PIN_MASK_HI[pSq] = LINE_BB[pairIdx + 1];
      }
      pw ^= lsb;
    }
    pw = pHi | 0;
    while (pw !== 0) {
      const lsb = pw & -pw;
      const s = 32 + (31 - Math.clz32(lsb));
      const pairIdx = (kSq * 64 + s) * 2;
      const bLo = BETWEEN_BB[pairIdx] & occUsLo;
      const bHi = BETWEEN_BB[pairIdx + 1] & occUsHi;
      if (popcount64(bLo, bHi) === 1) {
        const pSq = lsb64(bLo, bHi);
        pinnedLo |= BIT_LO[pSq];
        pinnedHi |= BIT_HI[pSq];
        PIN_MASK_LO[pSq] = LINE_BB[pairIdx];
        PIN_MASK_HI[pSq] = LINE_BB[pairIdx + 1];
      }
      pw ^= lsb;
    }
  };
  markPins(pinnersLo, pinnersHi);

  // 5. Castling (when not in check)
  if (numCheckers === 0) {
    if (us === WHITE && kSq === E1) {
      if (
        (board.castlingRights & CASTLE_WK) !== 0 &&
        (occAllLo & (BIT_LO[F1] | BIT_LO[G1])) === 0 &&
        !isSquareAttacked(board, F1, BLACK) &&
        !isSquareAttacked(board, G1, BLACK)
      ) {
        out[idx++] = encodeMove(E1, G1, FLAG_KING_CASTLE);
      }
      if (
        (board.castlingRights & CASTLE_WQ) !== 0 &&
        (occAllLo & (BIT_LO[B1] | BIT_LO[C1] | BIT_LO[D1])) === 0 &&
        !isSquareAttacked(board, D1, BLACK) &&
        !isSquareAttacked(board, C1, BLACK)
      ) {
        out[idx++] = encodeMove(E1, C1, FLAG_QUEEN_CASTLE);
      }
    } else if (us === BLACK && kSq === E8) {
      if (
        (board.castlingRights & CASTLE_BK) !== 0 &&
        (occAllHi & (BIT_HI[F8] | BIT_HI[G8])) === 0 &&
        !isSquareAttacked(board, F8, WHITE) &&
        !isSquareAttacked(board, G8, WHITE)
      ) {
        out[idx++] = encodeMove(E8, G8, FLAG_KING_CASTLE);
      }
      if (
        (board.castlingRights & CASTLE_BQ) !== 0 &&
        (occAllHi & (BIT_HI[B8] | BIT_HI[C8] | BIT_HI[D8])) === 0 &&
        !isSquareAttacked(board, D8, WHITE) &&
        !isSquareAttacked(board, C8, WHITE)
      ) {
        out[idx++] = encodeMove(E8, C8, FLAG_QUEEN_CASTLE);
      }
    }
  }

  // 6. Pawns
  const forward = us === WHITE ? 8 : -8;
  const startRank = us === WHITE ? 1 : 6;
  const promoRank = us === WHITE ? 7 : 0;
  const epSq = board.enPassantSquare;
  const pawnIdx = makePiece(us, PAWN) * 2;

  const generatePawnsForWord = (word: number, baseSq: number): void => {
    let pw = word | 0;
    while (pw !== 0) {
      const lsb = pw & -pw;
      const from = baseSq + (31 - Math.clz32(lsb));
      pw ^= lsb;

      const isPinned = ((pinnedLo & BIT_LO[from]) | (pinnedHi & BIT_HI[from])) !== 0;
      const pinLo = isPinned ? PIN_MASK_LO[from] : 0xffffffff;
      const pinHi = isPinned ? PIN_MASK_HI[from] : 0xffffffff;

      // Single & double push
      const push1 = from + forward;
      if (board.mailbox[push1] === NONE_PIECE) {
        if (((checkMaskLo & pinLo & BIT_LO[push1]) | (checkMaskHi & pinHi & BIT_HI[push1])) !== 0) {
          if (push1 >>> 3 === promoRank) {
            idx = emitQuietPromotions(from, push1, out, idx);
          } else {
            out[idx++] = encodeMove(from, push1, FLAG_QUIET);
          }
        }
        if (from >>> 3 === startRank) {
          const push2 = push1 + forward;
          if (
            board.mailbox[push2] === NONE_PIECE &&
            ((checkMaskLo & pinLo & BIT_LO[push2]) | (checkMaskHi & pinHi & BIT_HI[push2])) !== 0
          ) {
            out[idx++] = encodeMove(from, push2, FLAG_DOUBLE_PAWN_PUSH);
          }
        }
      }

      // Captures
      const pAttOffset = us * 128 + from * 2;
      const capLo = PAWN_ATTACKS[pAttOffset] & occThemLo & checkMaskLo & pinLo;
      const capHi = PAWN_ATTACKS[pAttOffset + 1] & occThemHi & checkMaskHi & pinHi;

      let cw = capLo | 0;
      while (cw !== 0) {
        const clsb = cw & -cw;
        const to = 31 - Math.clz32(clsb);
        cw ^= clsb;
        if (to >>> 3 === promoRank) {
          idx = emitCapturePromotions(from, to, out, idx);
        } else {
          out[idx++] = encodeMove(from, to, FLAG_CAPTURE);
        }
      }
      cw = capHi | 0;
      while (cw !== 0) {
        const clsb = cw & -cw;
        const to = 32 + (31 - Math.clz32(clsb));
        cw ^= clsb;
        if (to >>> 3 === promoRank) {
          idx = emitCapturePromotions(from, to, out, idx);
        } else {
          out[idx++] = encodeMove(from, to, FLAG_CAPTURE);
        }
      }

      // En passant capture
      if (
        epSq !== NO_SQUARE &&
        ((PAWN_ATTACKS[pAttOffset] & pinLo & BIT_LO[epSq]) |
          (PAWN_ATTACKS[pAttOffset + 1] & pinHi & BIT_HI[epSq])) !==
          0
      ) {
        const capSq = us === WHITE ? epSq - 8 : epSq + 8;
        const resolvesCheck =
          numCheckers === 0 ||
          checkerSq === capSq ||
          ((checkMaskLo & BIT_LO[epSq]) | (checkMaskHi & BIT_HI[epSq])) !== 0;

        if (resolvesCheck) {
          // Guard against horizontal/diagonal discovered check when both pawns vanish
          const occEpLo = (occAllLo ^ BIT_LO[from] ^ BIT_LO[capSq]) | BIT_LO[epSq];
          const occEpHi = (occAllHi ^ BIT_HI[from] ^ BIT_HI[capSq]) | BIT_HI[epSq];
          writeRookAttacks(kSq, occEpLo, occEpHi, TMP_ATT, 0);
          const orthoHit = ((TMP_ATT[0] & orthoAttackersLo) | (TMP_ATT[1] & orthoAttackersHi)) !== 0;
          if (!orthoHit) {
            writeBishopAttacks(kSq, occEpLo, occEpHi, TMP_ATT, 0);
            const diagHit = ((TMP_ATT[0] & diagAttackersLo) | (TMP_ATT[1] & diagAttackersHi)) !== 0;
            if (!diagHit) {
              out[idx++] = encodeMove(from, epSq, FLAG_EP_CAPTURE);
            }
          }
        }
      }
    }
  };
  generatePawnsForWord(board.pieces[pawnIdx], 0);
  generatePawnsForWord(board.pieces[pawnIdx + 1], 32);

  // 7. Knights (pinned knights can never move)
  const knightIdx = makePiece(us, KNIGHT) * 2;
  let nw = (board.pieces[knightIdx] & ~pinnedLo) | 0;
  while (nw !== 0) {
    const lsb = nw & -nw;
    const from = 31 - Math.clz32(lsb);
    nw ^= lsb;
    const tLo = KNIGHT_ATTACKS[from * 2] & ~occUsLo & checkMaskLo;
    const tHi = KNIGHT_ATTACKS[from * 2 + 1] & ~occUsHi & checkMaskHi;
    idx = emitMovesFromMask(from, tLo, tHi, occThemLo, occThemHi, out, idx);
  }
  nw = (board.pieces[knightIdx + 1] & ~pinnedHi) | 0;
  while (nw !== 0) {
    const lsb = nw & -nw;
    const from = 32 + (31 - Math.clz32(lsb));
    nw ^= lsb;
    const tLo = KNIGHT_ATTACKS[from * 2] & ~occUsLo & checkMaskLo;
    const tHi = KNIGHT_ATTACKS[from * 2 + 1] & ~occUsHi & checkMaskHi;
    idx = emitMovesFromMask(from, tLo, tHi, occThemLo, occThemHi, out, idx);
  }

  // 8. Bishops, Rooks, Queens
  const generateSliders = (
    pieceLo: number,
    pieceHi: number,
    writer: (sq: Square, oLo: number, oHi: number, att: Uint32Array, off: number) => void
  ): void => {
    let sw = pieceLo | 0;
    while (sw !== 0) {
      const lsb = sw & -sw;
      const from = 31 - Math.clz32(lsb);
      sw ^= lsb;
      const isPinned = (pinnedLo & BIT_LO[from]) !== 0;
      const allowedLo = ~occUsLo & checkMaskLo & (isPinned ? PIN_MASK_LO[from] : 0xffffffff);
      const allowedHi = ~occUsHi & checkMaskHi & (isPinned ? PIN_MASK_HI[from] : 0xffffffff);
      writer(from, occAllLo, occAllHi, TMP_ATT, 0);
      idx = emitMovesFromMask(
        from,
        TMP_ATT[0] & allowedLo,
        TMP_ATT[1] & allowedHi,
        occThemLo,
        occThemHi,
        out,
        idx
      );
    }
    sw = pieceHi | 0;
    while (sw !== 0) {
      const lsb = sw & -sw;
      const from = 32 + (31 - Math.clz32(lsb));
      sw ^= lsb;
      const isPinned = (pinnedHi & BIT_HI[from]) !== 0;
      const allowedLo = ~occUsLo & checkMaskLo & (isPinned ? PIN_MASK_LO[from] : 0xffffffff);
      const allowedHi = ~occUsHi & checkMaskHi & (isPinned ? PIN_MASK_HI[from] : 0xffffffff);
      writer(from, occAllLo, occAllHi, TMP_ATT, 0);
      idx = emitMovesFromMask(
        from,
        TMP_ATT[0] & allowedLo,
        TMP_ATT[1] & allowedHi,
        occThemLo,
        occThemHi,
        out,
        idx
      );
    }
  };

  const bishopIdx = makePiece(us, BISHOP) * 2;
  generateSliders(board.pieces[bishopIdx], board.pieces[bishopIdx + 1], writeBishopAttacks);

  const rookIdx = makePiece(us, ROOK) * 2;
  generateSliders(board.pieces[rookIdx], board.pieces[rookIdx + 1], writeRookAttacks);

  const queenIdx = makePiece(us, QUEEN) * 2;
  generateSliders(board.pieces[queenIdx], board.pieces[queenIdx + 1], writeQueenAttacks);

  return idx - offset;
}

export function getLegalMoves(board: Board): Move[] {
  const count = generateLegalMoves(board, TMP_LEGAL_BUF, 0);
  const moves: Move[] = new Array(count);
  for (let i = 0; i < count; i++) {
    moves[i] = TMP_LEGAL_BUF[i];
  }
  return moves;
}
