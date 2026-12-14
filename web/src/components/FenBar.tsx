import { FormEvent, useEffect, useState } from "react";

interface FenBarProps {
  currentFen: string;
  disabled?: boolean;
  onLoadFen: (fen: string) => Promise<void>;
}

export function FenBar({ currentFen, disabled = false, onLoadFen }: FenBarProps) {
  const [fenDraft, setFenDraft] = useState(currentFen);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setFenDraft(currentFen);
  }, [currentFen]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!fenDraft.trim() || disabled) return;
    void onLoadFen(fenDraft.trim());
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentFen);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <form className="fen-bar" onSubmit={handleSubmit} aria-labelledby="fen-label">
      <label id="fen-label" htmlFor="fen-input" className="fen-bar__label">
        FEN Position
      </label>
      <div className="fen-bar__row">
        <input
          id="fen-input"
          name="fen"
          type="text"
          className="fen-bar__input"
          value={fenDraft}
          onChange={(e) => setFenDraft(e.target.value)}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={disabled}
        />
        <button type="submit" className="btn" disabled={disabled || !fenDraft.trim()}>
          Load FEN
        </button>
        <button type="button" className="btn" onClick={() => void handleCopy()}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </form>
  );
}
