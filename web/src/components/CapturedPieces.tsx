import { ColorCode, PieceSymbol } from "../types";
import { ChessPieceSvg } from "./ChessPieces";

interface CapturedPiecesProps {
  label: string;
  roleLabel: string;
  isTurn: boolean;
  capturedPieces: readonly PieceSymbol[];
  advantagePawns: number;
  sideColor: ColorCode;
}

export function CapturedPieces({
  label,
  roleLabel,
  isTurn,
  capturedPieces,
  advantagePawns,
  sideColor
}: CapturedPiecesProps) {
  return (
    <div className={`player-bar ${isTurn ? "player-bar--active" : ""}`}>
      <div className="player-bar__identity">
        <span
          className={`player-dot ${sideColor === "w" ? "player-dot--white" : "player-dot--black"}`}
          aria-hidden="true"
        />
        <span className="player-bar__name">{label}</span>
        <span className="player-bar__role">{roleLabel}</span>
      </div>
      <div className="player-bar__captures">
        {capturedPieces.length > 0 && (
          <div className="captured-list" aria-label={`Captured pieces: ${capturedPieces.join(" ")}`}>
            {capturedPieces.map((piece, idx) => (
              <ChessPieceSvg key={`${piece}-${idx}`} piece={piece} className="captured-svg" />
            ))}
          </div>
        )}
        {advantagePawns > 0 && (
          <span className="material-badge">+{advantagePawns}</span>
        )}
      </div>
    </div>
  );
}
