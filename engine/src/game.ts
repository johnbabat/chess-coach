import { isInCheck } from "./attacks.js";
import { Board } from "./board.js";
import { evaluateWhitePerspective, materialBalanceCp } from "./eval.js";
import { START_FEN, parseFen, serializeFen } from "./fen.js";
import { getLegalMoves } from "./movegen.js";
import { moveToSan, parseSanMove, parseUciMove } from "./notation.js";
import { SearchResult, searchBestMove } from "./search.js";
import {
  BLACK,
  Move,
  NONE_PIECE,
  PAWN,
  PieceCode,
  PromotionChar,
  WHITE,
  isCastleMove,
  isCaptureMove,
  isEnPassantMove,
  makePiece,
  moveFrom,
  moveTo,
  moveToUci,
  pieceToChar,
  promotionCharOf,
  squareToString
} from "./types.js";

export type GameStatus =
  | "ongoing"
  | "checkmate"
  | "stalemate"
  | "draw_fifty_move"
  | "draw_insufficient_material"
  | "draw_repetition";

export interface LegalMoveDto {
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion?: PromotionChar;
  isCapture: boolean;
  isCastle: boolean;
  isEnPassant: boolean;
}

export interface MoveRecordDto {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  uci: string;
  san: string;
  fenAfter: string;
}

export interface GameStateDto {
  fen: string;
  initialFen: string;
  sideToMove: "w" | "b";
  inCheck: boolean;
  checkSquare: string | null;
  status: GameStatus;
  winner: "w" | "b" | null;
  evalCp: number;
  mateIn: number | null;
  lastMove: { from: string; to: string; uci: string; san: string } | null;
  history: MoveRecordDto[];
  legalMoves: LegalMoveDto[];
  capturedByWhite: string[];
  capturedByBlack: string[];
  materialDiff: number;
  canUndo: boolean;
}

interface InternalHistoryItem {
  record: MoveRecordDto;
  capturedBy: "w" | "b" | null;
  capturedPieceChar: string | null;
}

export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GameError";
  }
}

export class GameSession {
  private initialFen: string = START_FEN;
  private board: Board = parseFen(START_FEN);
  private history: InternalHistoryItem[] = [];
  private lastSearchEvalCp: number | null = null;
  private lastSearchMateIn: number | null = null;

  constructor(initialFen = START_FEN) {
    this.loadFen(initialFen);
  }

  reset(): GameStateDto {
    return this.loadFen(START_FEN);
  }

  loadFen(fen: string): GameStateDto {
    const parsed = parseFen(fen);
    this.initialFen = serializeFen(parsed);
    this.board = parsed;
    this.history = [];
    this.lastSearchEvalCp = null;
    this.lastSearchMateIn = null;
    return this.getState();
  }

  getLegalMoveDtos(): LegalMoveDto[] {
    if (this.computeStatus(getLegalMoves(this.board)) !== "ongoing") {
      return [];
    }
    const moves = getLegalMoves(this.board);
    return moves.map((m) => ({
      uci: moveToUci(m),
      san: moveToSan(this.board, m, moves),
      from: squareToString(moveFrom(m)),
      to: squareToString(moveTo(m)),
      promotion: promotionCharOf(m),
      isCapture: isCaptureMove(m),
      isCastle: isCastleMove(m),
      isEnPassant: isEnPassantMove(m)
    }));
  }

  applyMoveInput(input: {
    uci?: string;
    from?: string;
    to?: string;
    promotion?: string;
    san?: string;
  }): GameStateDto {
    const currentStatus = this.computeStatus(getLegalMoves(this.board));
    if (currentStatus !== "ongoing") {
      throw new GameError(`Cannot play a move: game is already over (${currentStatus})`);
    }

    let move: Move | null = null;
    if (typeof input.uci === "string" && input.uci.trim()) {
      move = parseUciMove(this.board, input.uci);
      if (move === null) {
        throw new GameError(`Illegal UCI move: "${input.uci}"`);
      }
    } else if (typeof input.from === "string" && typeof input.to === "string") {
      const promo = typeof input.promotion === "string" ? input.promotion.toLowerCase() : "";
      const uci = `${input.from.trim().toLowerCase()}${input.to.trim().toLowerCase()}${promo}`;
      move = parseUciMove(this.board, uci);
      if (move === null) {
        throw new GameError(`Illegal move: "${uci}"`);
      }
    } else if (typeof input.san === "string" && input.san.trim()) {
      move = parseSanMove(this.board, input.san);
      if (move === null) {
        throw new GameError(`Illegal SAN move: "${input.san}"`);
      }
    } else {
      throw new GameError("Move payload must provide 'uci', 'from'+'to', or 'san'");
    }

    this.commitMove(move);
    this.lastSearchEvalCp = null;
    this.lastSearchMateIn = null;
    return this.getState();
  }

  playBotMove(depth = 3): { state: GameStateDto; search: SearchResult } {
    const legalMoves = getLegalMoves(this.board);
    const currentStatus = this.computeStatus(legalMoves);
    if (currentStatus !== "ongoing") {
      throw new GameError(`Cannot request bot move: game is already over (${currentStatus})`);
    }

    const search = searchBestMove(this.board, depth);
    if (search.bestMove === null) {
      throw new GameError("No legal move found by search");
    }

    this.commitMove(search.bestMove);
    this.lastSearchEvalCp = search.scoreCp;
    this.lastSearchMateIn = search.mateIn;
    return {
      state: this.getState(),
      search
    };
  }

  undo(count = 1): GameStateDto {
    const steps = Math.max(1, Math.min(this.history.length, Math.floor(count)));
    if (this.history.length === 0) {
      return this.getState();
    }
    for (let i = 0; i < steps; i++) {
      this.board.unmakeMove();
      this.history.pop();
    }
    this.lastSearchEvalCp = null;
    this.lastSearchMateIn = null;
    return this.getState();
  }

  private commitMove(move: Move): void {
    const legal = getLegalMoves(this.board);
    const san = moveToSan(this.board, move, legal);
    const uci = moveToUci(move);
    const color: "w" | "b" = this.board.sideToMove === WHITE ? "w" : "b";
    const moveNumber = this.board.fullmoveNumber;

    let capturedPieceChar: string | null = null;
    if (isEnPassantMove(move)) {
      const capPiece = makePiece(this.board.sideToMove === WHITE ? BLACK : WHITE, PAWN);
      capturedPieceChar = pieceToChar(capPiece);
    } else if (isCaptureMove(move)) {
      const cap = this.board.pieceAt(moveTo(move));
      if (cap !== NONE_PIECE) {
        capturedPieceChar = pieceToChar(cap as PieceCode);
      }
    }

    this.board.makeMove(move);
    const fenAfter = serializeFen(this.board);

    this.history.push({
      record: {
        ply: this.history.length + 1,
        moveNumber,
        color,
        uci,
        san,
        fenAfter
      },
      capturedBy: capturedPieceChar ? color : null,
      capturedPieceChar
    });
  }

  private computeStatus(legalMoves: readonly Move[]): GameStatus {
    if (legalMoves.length === 0) {
      return isInCheck(this.board, this.board.sideToMove) ? "checkmate" : "stalemate";
    }
    if (this.board.isFiftyMoveDraw()) {
      return "draw_fifty_move";
    }
    if (this.board.isThreefoldRepetition()) {
      return "draw_repetition";
    }
    if (this.board.isInsufficientMaterial()) {
      return "draw_insufficient_material";
    }
    return "ongoing";
  }

  getState(): GameStateDto {
    const legalMoves = getLegalMoves(this.board);
    const status = this.computeStatus(legalMoves);
    const inCheck = isInCheck(this.board, this.board.sideToMove);
    const kSq = this.board.kingSquare(this.board.sideToMove);
    const checkSquare = inCheck && kSq >= 0 ? squareToString(kSq) : null;

    let winner: "w" | "b" | null = null;
    if (status === "checkmate") {
      winner = this.board.sideToMove === WHITE ? "b" : "w";
    }

    const legalMoveDtos: LegalMoveDto[] =
      status === "ongoing"
        ? legalMoves.map((m) => ({
            uci: moveToUci(m),
            san: moveToSan(this.board, m, legalMoves),
            from: squareToString(moveFrom(m)),
            to: squareToString(moveTo(m)),
            promotion: promotionCharOf(m),
            isCapture: isCaptureMove(m),
            isCastle: isCastleMove(m),
            isEnPassant: isEnPassantMove(m)
          }))
        : [];

    const capturedByWhite: string[] = [];
    const capturedByBlack: string[] = [];
    for (const item of this.history) {
      if (item.capturedBy === "w" && item.capturedPieceChar) {
        capturedByWhite.push(item.capturedPieceChar);
      } else if (item.capturedBy === "b" && item.capturedPieceChar) {
        capturedByBlack.push(item.capturedPieceChar);
      }
    }

    const lastHist = this.history.length > 0 ? this.history[this.history.length - 1].record : null;
    const lastMove = lastHist
      ? {
          from: lastHist.uci.slice(0, 2),
          to: lastHist.uci.slice(2, 4),
          uci: lastHist.uci,
          san: lastHist.san
        }
      : null;

    let evalCp = this.lastSearchEvalCp ?? evaluateWhitePerspective(this.board);
    let mateIn = this.lastSearchMateIn;
    if (status === "checkmate") {
      evalCp = winner === "w" ? 100_000 : -100_000;
      mateIn = 0;
    } else if (status !== "ongoing") {
      evalCp = 0;
      mateIn = null;
    }

    return {
      fen: serializeFen(this.board),
      initialFen: this.initialFen,
      sideToMove: this.board.sideToMove === WHITE ? "w" : "b",
      inCheck,
      checkSquare,
      status,
      winner,
      evalCp,
      mateIn,
      lastMove,
      history: this.history.map((h) => h.record),
      legalMoves: legalMoveDtos,
      capturedByWhite,
      capturedByBlack,
      materialDiff: materialBalanceCp(this.board),
      canUndo: this.history.length > 0
    };
  }
}
