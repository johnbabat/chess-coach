import { useCallback, useEffect, useState } from "react";
import { ApiError, chessApi } from "./api";
import { formatStatusMessage } from "./boardHelpers";
import { ChessBoard } from "./components/ChessBoard";
import { ColorCode, GameStateDto, LegalMoveDto } from "./types";

export function App() {
  const [gameState, setGameState] = useState<GameStateDto | null>(null);
  const [playerColor, setPlayerColor] = useState<ColorCode>("w");
  const [orientation, setOrientation] = useState<ColorCode>("w");
  const [botThinking, setBotThinking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runBotIfTurn = useCallback(
    async (state: GameStateDto, humanColor: ColorCode) => {
      if (state.status !== "ongoing" || state.sideToMove === humanColor) {
        return;
      }
      setBotThinking(true);
      try {
        const res = await chessApi.requestBotMove(3);
        setGameState(res.state);
      } catch (err) {
        setErrorMessage(err instanceof ApiError ? err.message : "Engine failed to compute move");
      } finally {
        setBotThinking(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    chessApi
      .getState()
      .then((state) => {
        if (active) {
          setGameState(state);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMessage("Could not connect to local engine server at http://127.0.0.1:8080");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleNewGame = async (asColor: ColorCode = playerColor) => {
    setErrorMessage(null);
    setPlayerColor(asColor);
    setOrientation(asColor);
    try {
      const fresh = await chessApi.newGame();
      setGameState(fresh);
      await runBotIfTurn(fresh, asColor);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Failed to start new game");
    }
  };

  const handleMoveAttempt = async (
    from: string,
    to: string,
    candidates: LegalMoveDto[]
  ) => {
    setErrorMessage(null);
    const chosen = candidates.find((m) => m.promotion === "q") ?? candidates[0];
    try {
      const nextState = await chessApi.submitMove({
        from,
        to,
        promotion: chosen.promotion
      });
      setGameState(nextState);
      await runBotIfTurn(nextState, playerColor);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Illegal move");
    }
  };

  const statusText = gameState
    ? formatStatusMessage(gameState, botThinking)
    : "Connecting to Chess Coach engine...";

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand-block">
          <h1 className="brand-title">Chess Coach</h1>
          <span className="milestone-pill">M0 Baseline</span>
        </div>
        <div className="toolbar">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleNewGame(playerColor)}
            disabled={botThinking}
          >
            New Game
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setOrientation((prev) => (prev === "w" ? "b" : "w"))}
          >
            Flip Board
          </button>
        </div>
      </header>

      <div
        className={`status-banner ${gameState?.inCheck ? "status-banner--check" : ""}`}
        role="status"
        aria-live="polite"
      >
        <span>{statusText}</span>
        {errorMessage && <span className="status-error">{errorMessage}</span>}
      </div>

      <main className="workspace-grid">
        <section className="board-column" aria-label="Chessboard">
          <div className="board-stage">
            <div className="board-frame">
              {gameState && (
                <ChessBoard
                  fen={gameState.fen}
                  orientation={orientation}
                  playerColor={playerColor}
                  sideToMove={gameState.sideToMove}
                  legalMoves={gameState.legalMoves}
                  lastMove={gameState.lastMove}
                  checkSquare={gameState.checkSquare}
                  disabled={botThinking}
                  onMoveAttempt={(from, to, candidates) =>
                    void handleMoveAttempt(from, to, candidates)
                  }
                />
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
