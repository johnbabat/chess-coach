import { useEffect, useRef } from "react";
import { ColorCode, PieceSymbol, PromotionPiece } from "../types";
import { ChessPieceSvg } from "./ChessPieces";

interface PromotionDialogProps {
  open: boolean;
  color: ColorCode;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

const PROMO_OPTIONS: ReadonlyArray<{ value: PromotionPiece; label: string }> = [
  { value: "q", label: "Queen" },
  { value: "r", label: "Rook" },
  { value: "b", label: "Bishop" },
  { value: "n", label: "Knight" }
];

export function PromotionDialog({ open, color, onSelect, onCancel }: PromotionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const val = dialog.returnValue;
    dialog.returnValue = "";
    if (val === "q" || val === "r" || val === "b" || val === "n") {
      onSelect(val);
    } else {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="promo-dialog"
      aria-labelledby="promo-dialog-title"
      onClose={handleClose}
    >
      <h1 id="promo-dialog-title" className="promo-dialog__title">
        Choose promotion piece
      </h1>
      <form method="dialog" className="promo-dialog__form">
        <div className="promo-dialog__grid">
          {PROMO_OPTIONS.map((opt, idx) => {
            const symbol = (
              color === "w" ? opt.value.toUpperCase() : opt.value
            ) as PieceSymbol;
            return (
              <button
                key={opt.value}
                type="submit"
                value={opt.value}
                className="promo-choice"
                autoFocus={idx === 0}
              >
                <ChessPieceSvg piece={symbol} className="promo-choice__svg" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
        <div className="promo-dialog__actions">
          <button type="submit" value="cancel" className="btn">
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
