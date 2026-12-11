import { useState } from "react";
import {
  getSquareDisplayInfo,
  legalTargetsByDestination,
  parseFenPlacement,
  pieceColor,
  pieceName
} from "../boardHelpers";
import { ColorCode, LegalMoveDto } from "../types";
import { ChessPieceSvg } from "./ChessPieces";

interface ChessBoardProps {
  fen: string;
  orientation: ColorCode;
  playerColor: ColorCode;
  sideToMove: ColorCode;
  legalMoves: readonly LegalMoveDto[];
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  disabled?: boolean;
  onMoveAttempt: (from: string, to: string, candidates: LegalMoveDto[]) => void;
}

export function ChessBoard({
  fen,
  orientation,
  playerColor,
  sideToMove,
  legalMoves,
  lastMove,
  checkSquare,
  disabled = false,
  onMoveAttempt
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragOrigin, setDragOrigin] = useState<string | null>(null);

  const placement = parseFenPlacement(fen);
  const activeSource = selectedSquare ?? dragOrigin;
  const targets = activeSource ? legalTargetsByDestination(legalMoves, activeSource) : new Map();

  const canInteract = !disabled && sideToMove === playerColor && legalMoves.length > 0;

  const handleSquareClick = (square: string) => {
    if (!canInteract) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      const targetCandidates = targets.get(square);
      if (targetCandidates && targetCandidates.length > 0) {
        setSelectedSquare(null);
        setDragOrigin(null);
        onMoveAttempt(selectedSquare, square, targetCandidates);
        return;
      }
    }

    const piece = placement[square];
    if (piece && pieceColor(piece) === playerColor) {
      const hasMoves = legalMoves.some((m) => m.from === square);
      setSelectedSquare(hasMoves ? square : null);
    } else {
      setSelectedSquare(null);
    }
  };

  return (
    <div
      className="board-grid"
      role="group"
      aria-label={`Chessboard, ${orientation === "w" ? "White" : "Black"} perspective`}
    >
      {Array.from({ length: 64 }, (_, idx) => {
        const info = getSquareDisplayInfo(idx, orientation);
        const piece = placement[info.square] ?? null;
        const moveCandidates = targets.get(info.square) as LegalMoveDto[] | undefined;
        const isLegalTarget = Boolean(moveCandidates && moveCandidates.length > 0);
        const isCaptureTarget = Boolean(
          isLegalTarget && (piece !== null || moveCandidates?.some((m) => m.isEnPassant))
        );
        const isSelected = selectedSquare === info.square;
        const isLastMove =
          lastMove !== null && (lastMove.from === info.square || lastMove.to === info.square);
        const isCheck = checkSquare === info.square;

        const ownPieceMovable =
          canInteract &&
          piece !== null &&
          pieceColor(piece) === playerColor &&
          legalMoves.some((m) => m.from === info.square);

        const labelParts = [info.square];
        labelParts.push(piece ? pieceName(piece) : "empty");
        if (isCheck) labelParts.push("king in check");
        if (isSelected) labelParts.push("selected");
        if (isLegalTarget) labelParts.push(isCaptureTarget ? "legal capture" : "legal move");

        const classes = [
          "square",
          info.isDark ? "square--dark" : "square--light",
          isLastMove ? "square--last-move" : "",
          isSelected ? "square--selected" : "",
          isCheck ? "square--check" : "",
          isLegalTarget ? "square--legal" : "",
          isCaptureTarget ? "square--legal-capture" : ""
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <button
            key={info.square}
            type="button"
            className={classes}
            aria-label={labelParts.join(", ")}
            aria-pressed={isSelected}
            onClick={() => handleSquareClick(info.square)}
            draggable={ownPieceMovable}
            onDragStart={(e) => {
              if (!ownPieceMovable) {
                e.preventDefault();
                return;
              }
              setDragOrigin(info.square);
              setSelectedSquare(info.square);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", info.square);
            }}
            onDragOver={(e) => {
              if (canInteract && isLegalTarget) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const origin = dragOrigin ?? e.dataTransfer.getData("text/plain");
              if (!canInteract || !origin) return;
              const dropTargets = legalTargetsByDestination(legalMoves, origin).get(info.square);
              if (dropTargets && dropTargets.length > 0) {
                setSelectedSquare(null);
                setDragOrigin(null);
                onMoveAttempt(origin, info.square, dropTargets);
              }
            }}
            onDragEnd={() => {
              setDragOrigin(null);
            }}
          >
            {info.rankLabel && (
              <span className="coord coord--rank" aria-hidden="true">
                {info.rankLabel}
              </span>
            )}
            {info.fileLabel && (
              <span className="coord coord--file" aria-hidden="true">
                {info.fileLabel}
              </span>
            )}
            {piece && <ChessPieceSvg piece={piece} className="piece-svg" />}
            {isLegalTarget && !isCaptureTarget && (
              <span className="legal-dot" aria-hidden="true" />
            )}
            {isCaptureTarget && <span className="legal-ring" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
