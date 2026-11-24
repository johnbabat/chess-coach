import { isInCheck } from "./attacks.js";
import { Board } from "./board.js";
import {
  A1,
  A8,
  BLACK,
  CASTLE_BK,
  CASTLE_BQ,
  CASTLE_WK,
  CASTLE_WQ,
  E1,
  E8,
  H1,
  H8,
  KING,
  NONE_PIECE,
  NO_SQUARE,
  PAWN,
  PieceCode,
  ROOK,
  WHITE,
  charToPiece,
  fileOf,
  makePiece,
  oppositeColor,
  parseSquare,
  pieceToChar,
  rankOf,
  squareIndex,
  squareToString
} from "./types.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export class FenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FenError";
  }
}

export function parseFen(fen: string): Board {
  const trimmed = fen.trim();
  if (!trimmed) {
    throw new FenError("FEN string is empty");
  }

  const fields = trimmed.split(/\s+/);
  if (fields.length !== 6) {
    throw new FenError(`Expected 6 FEN fields, found ${fields.length}`);
  }

  const [placement, sideStr, castlingStr, epStr, halfmoveStr, fullmoveStr] = fields;
  const ranks = placement.split("/");
  if (ranks.length !== 8) {
    throw new FenError(`Expected 8 ranks in piece placement, found ${ranks.length}`);
  }

  const board = new Board();
  let whiteKings = 0;
  let blackKings = 0;

  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r];
    const boardRank = 7 - r;
    let file = 0;
    let prevWasDigit = false;

    for (let i = 0; i < rankStr.length; i++) {
      const ch = rankStr[i];
      if (ch >= "1" && ch <= "8") {
        if (prevWasDigit) {
          throw new FenError(`Invalid consecutive digits in rank ${8 - r}: "${rankStr}"`);
        }
        file += ch.charCodeAt(0) - 48;
        prevWasDigit = true;
      } else {
        prevWasDigit = false;
        const piece = charToPiece(ch);
        if (piece === null) {
          throw new FenError(`Invalid piece character '${ch}' in rank ${8 - r}`);
        }
        if (file >= 8) {
          throw new FenError(`Rank ${8 - r} overflows 8 files: "${rankStr}"`);
        }
        if ((boardRank === 0 || boardRank === 7) && (piece === makePiece(WHITE, PAWN) || piece === makePiece(BLACK, PAWN))) {
          throw new FenError(`Pawn cannot be placed on rank ${boardRank + 1}`);
        }
        if (piece === makePiece(WHITE, KING)) {
          whiteKings++;
        } else if (piece === makePiece(BLACK, KING)) {
          blackKings++;
        }
        board.putPiece(piece, squareIndex(file, boardRank));
        file++;
      }
    }

    if (file !== 8) {
      throw new FenError(`Rank ${8 - r} has ${file} squares instead of 8`);
    }
  }

  if (whiteKings !== 1 || blackKings !== 1) {
    throw new FenError(`Board must contain exactly 1 White king and 1 Black king (found W:${whiteKings}, B:${blackKings})`);
  }

  const wkSq = board.kingSquare(WHITE);
  const bkSq = board.kingSquare(BLACK);
  if (Math.abs(fileOf(wkSq) - fileOf(bkSq)) <= 1 && Math.abs(rankOf(wkSq) - rankOf(bkSq)) <= 1) {
    throw new FenError("White and Black kings cannot be adjacent");
  }

  if (sideStr === "w") {
    board.sideToMove = WHITE;
  } else if (sideStr === "b") {
    board.sideToMove = BLACK;
  } else {
    throw new FenError(`Invalid side to move '${sideStr}'; expected 'w' or 'b'`);
  }

  if (castlingStr !== "-") {
    let seen = "";
    let rights = 0;
    for (let i = 0; i < castlingStr.length; i++) {
      const ch = castlingStr[i];
      if (seen.includes(ch)) {
        throw new FenError(`Duplicate castling flag '${ch}' in "${castlingStr}"`);
      }
      seen += ch;
      switch (ch) {
        case "K":
          if (board.pieceAt(E1) !== makePiece(WHITE, KING) || board.pieceAt(H1) !== makePiece(WHITE, ROOK)) {
            throw new FenError("Castling right 'K' requires White king on e1 and rook on h1");
          }
          rights |= CASTLE_WK;
          break;
        case "Q":
          if (board.pieceAt(E1) !== makePiece(WHITE, KING) || board.pieceAt(A1) !== makePiece(WHITE, ROOK)) {
            throw new FenError("Castling right 'Q' requires White king on e1 and rook on a1");
          }
          rights |= CASTLE_WQ;
          break;
        case "k":
          if (board.pieceAt(E8) !== makePiece(BLACK, KING) || board.pieceAt(H8) !== makePiece(BLACK, ROOK)) {
            throw new FenError("Castling right 'k' requires Black king on e8 and rook on h8");
          }
          rights |= CASTLE_BK;
          break;
        case "q":
          if (board.pieceAt(E8) !== makePiece(BLACK, KING) || board.pieceAt(A8) !== makePiece(BLACK, ROOK)) {
            throw new FenError("Castling right 'q' requires Black king on e8 and rook on a8");
          }
          rights |= CASTLE_BQ;
          break;
        default:
          throw new FenError(`Invalid castling flag '${ch}' in "${castlingStr}"`);
      }
    }
    board.castlingRights = rights;
  }

  if (epStr === "-") {
    board.enPassantSquare = NO_SQUARE;
  } else {
    const epSq = parseSquare(epStr);
    if (epSq === null) {
      throw new FenError(`Invalid en passant square '${epStr}'`);
    }
    const expectedRank = board.sideToMove === WHITE ? 5 : 2; // rank 6 (idx 5) or rank 3 (idx 2)
    if (rankOf(epSq) !== expectedRank) {
      throw new FenError(`En passant square '${epStr}' is invalid for side '${sideStr}'`);
    }
    if (board.pieceAt(epSq) !== NONE_PIECE) {
      throw new FenError(`En passant target square '${epStr}' must be empty`);
    }
    board.enPassantSquare = epSq;
  }

  if (!/^\d+$/.test(halfmoveStr)) {
    throw new FenError(`Invalid halfmove clock '${halfmoveStr}'`);
  }
  board.halfmoveClock = Number.parseInt(halfmoveStr, 10);

  if (!/^\d+$/.test(fullmoveStr)) {
    throw new FenError(`Invalid fullmove number '${fullmoveStr}'`);
  }
  const fullmove = Number.parseInt(fullmoveStr, 10);
  if (fullmove < 1) {
    throw new FenError(`Fullmove number must be at least 1, got ${fullmove}`);
  }
  board.fullmoveNumber = fullmove;

  board.recomputeHash();

  if (isInCheck(board, oppositeColor(board.sideToMove))) {
    throw new FenError("Side not to move cannot already have its king in check");
  }

  return board;
}

export function serializeFen(board: Board): string {
  const rankStrings: string[] = [];

  for (let r = 7; r >= 0; r--) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const piece = board.pieceAt(squareIndex(f, r));
      if (piece === NONE_PIECE) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += pieceToChar(piece as PieceCode);
      }
    }
    if (empty > 0) {
      row += String(empty);
    }
    rankStrings.push(row);
  }

  const side = board.sideToMove === WHITE ? "w" : "b";

  let castling = "";
  if ((board.castlingRights & CASTLE_WK) !== 0) castling += "K";
  if ((board.castlingRights & CASTLE_WQ) !== 0) castling += "Q";
  if ((board.castlingRights & CASTLE_BK) !== 0) castling += "k";
  if ((board.castlingRights & CASTLE_BQ) !== 0) castling += "q";
  if (!castling) castling = "-";

  const ep = board.enPassantSquare === NO_SQUARE ? "-" : squareToString(board.enPassantSquare);

  return `${rankStrings.join("/")} ${side} ${castling} ${ep} ${board.halfmoveClock} ${board.fullmoveNumber}`;
}
