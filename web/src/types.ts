export type ColorCode = "w" | "b";
export type PromotionPiece = "n" | "b" | "r" | "q";

export type PieceSymbol =
  | "P"
  | "N"
  | "B"
  | "R"
  | "Q"
  | "K"
  | "p"
  | "n"
  | "b"
  | "r"
  | "q"
  | "k";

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
  promotion?: PromotionPiece;
  isCapture: boolean;
  isCastle: boolean;
  isEnPassant: boolean;
}

export interface MoveRecordDto {
  ply: number;
  moveNumber: number;
  color: ColorCode;
  uci: string;
  san: string;
  fenAfter: string;
}

export interface GameStateDto {
  fen: string;
  initialFen: string;
  sideToMove: ColorCode;
  inCheck: boolean;
  checkSquare: string | null;
  status: GameStatus;
  winner: ColorCode | null;
  evalCp: number;
  mateIn: number | null;
  lastMove: {
    from: string;
    to: string;
    uci: string;
    san: string;
  } | null;
  history: MoveRecordDto[];
  legalMoves: LegalMoveDto[];
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  materialDiff: number;
  canUndo: boolean;
}

export interface BotMoveResponse {
  state: GameStateDto;
  search: {
    uci: string | null;
    san: string | null;
    scoreCp: number;
    mateIn: number | null;
    depth: number;
    nodes: number;
  };
}
