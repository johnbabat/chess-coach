import { useCallback, useEffect, useState } from "react";
import { ApiError, chessApi } from "./api";
import { evalToWhitePercent, formatStatusMessage } from "./boardHelpers";
import { CapturedPieces } from "./components/CapturedPieces";
import { ChessBoard } from "./components/ChessBoard";
import { CoachPanel } from "./components/CoachPanel";
import { FenBar } from "./components/FenBar";
import { MoveList } from "./components/MoveList";
import { PromotionDialog } from "./components/PromotionDialog";
import { ColorCode, GameStateDto, LegalMoveDto, PromotionPiece } from "./types";

interface PendingPromotion {
  from: string;
  to: string;
  color: ColorCode;
}

export function App() {
  const [gameState, setGameState] = useState<GameStateDto | null>(null);
  const [playerColor, setPlayerColor] = useState<ColorCode>("w");
  const [orientation, setOrientation] = useState<ColorCode>("w");
  const [botThinking, setBotThinking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [lastSearchInfo, setLastSearchInfo] = useState<{
    san: string | null;
    depth: number;
    nodes: number;
  } | null>(null);

  const runBotIfTurn = useCallback(
    async (state: GameStateDto, humanColor: ColorCode) => {
      if (state.status !== "ongoing" || state.sideToMove === humanColor) {
        return;
      }
      setBotThinking(true);
      try {
        const res = await chessApi.requestBotMove(3);
        setGameState(res.state);
        setLastSearchInfo({
          san: res.search.san,
          depth: res.search.depth,
          nodes: res.search.nodes
        });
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
    setPendingPromotion(null);
    setLastSearchInfo(null);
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

  const handleSelectSide = async (asColor: ColorCode) => {
    if (asColor === playerColor) return;
    setErrorMessage(null);
    setPendingPromotion(null);
    setPlayerColor(asColor);
    setOrientation(asColor);
    if (gameState) {
      await runBotIfTurn(gameState, asColor);
    }
  };

  const executePlayerMove = async (from: string, to: string, promotion?: PromotionPiece) => {
    setErrorMessage(null);
    try {
      const nextState = await chessApi.submitMove({ from, to, promotion });
      setGameState(nextState);
      await runBotIfTurn(nextState, playerColor);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Illegal move");
    }
  };

  const handleMoveAttempt = (from: string, to: string, candidates: LegalMoveDto[]) => {
    if (candidates.length > 1 && candidates.some((m) => m.promotion !== undefined)) {
      setPendingPromotion({
        from,
        to,
        color: gameState?.sideToMove ?? playerColor
      });
      return;
    }
    void executePlayerMove(from, to, candidates[0]?.promotion);
  };

  const handleUndo = async () => {
    if (!gameState?.canUndo || botThinking) return;
    setErrorMessage(null);
    setPendingPromotion(null);
    setLastSearchInfo(null);
    const pliesToUndo =
      gameState.sideToMove === playerColor && gameState.history.length >= 2 ? 2 : 1;
    try {
      const nextState = await chessApi.undoMoves(pliesToUndo);
      setGameState(nextState);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Failed to undo move");
    }
  };

  const handleLoadFen = async (fen: string) => {
    setErrorMessage(null);
    setPendingPromotion(null);
    setLastSearchInfo(null);
    try {
      const loaded = await chessApi.loadFen(fen);
      setGameState(loaded);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Invalid FEN string");
    }
  };

  const statusText = gameState
    ? formatStatusMessage(gameState, botThinking)
    : "Connecting to Chess Coach engine...";

  const topColor: ColorCode = orientation === "w" ? "b" : "w";
  const bottomColor: ColorCode = orientation;

  const whiteAdvantage = Math.max(0, Math.round((gameState?.materialDiff ?? 0) / 100));
  const blackAdvantage = Math.max(0, Math.round(-(gameState?.materialDiff ?? 0) / 100));
  const evalCp = gameState?.evalCp ?? 0;
  const mateIn = gameState?.mateIn ?? null;
  const whitePct = evalToWhitePercent(evalCp, mateIn);

  const renderPlayerBar = (side: ColorCode) => {
    const isHuman = side === playerColor;
    return (
      <CapturedPieces
        label={side === "w" ? "White" : "Black"}
        roleLabel={isHuman ? "You" : "Engine (M0)"}
        isTurn={gameState?.status === "ongoing" && gameState.sideToMove === side}
        capturedPieces={
          side === "w" ? gameState?.capturedByWhite ?? [] : gameState?.capturedByBlack ?? []
        }
        advantagePawns={side === "w" ? whiteAdvantage : blackAdvantage}
        sideColor={side}
      />
    );
  };

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand-block">
          <h1 className="brand-title">Chess Coach</h1>
          <span className="milestone-pill">M0 Baseline</span>
        </div>
        <div className="toolbar">
          <div className="side-toggle" role="group" aria-label="Play as">
            <button
              type="button"
              className={`btn ${playerColor === "w" ? "btn--active" : ""}`}
              aria-pressed={playerColor === "w"}
              onClick={() => void handleSelectSide("w")}
              disabled={botThinking}
            >
              Play White
            </button>
            <button
              type="button"
              className={`btn ${playerColor === "b" ? "btn--active" : ""}`}
              aria-pressed={playerColor === "b"}
              onClick={() => void handleSelectSide("b")}
              disabled={botThinking}
            >
              Play Black
            </button>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => setOrientation((prev) => (prev === "w" ? "b" : "w"))}
          >
            Flip Board
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void handleUndo()}
            disabled={!gameState?.canUndo || botThinking}
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleNewGame(playerColor)}
            disabled={botThinking}
          >
            New Game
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

      <div className="workspace-grid">
        <main className="board-column">
          {renderPlayerBar(topColor)}

          <div className="board-stage">
            <div className="eval-vbar" aria-hidden="true">
              <div
                className="eval-vbar__white"
                style={{
                  height: `${whitePct}%`,
                  alignSelf: orientation === "w" ? "flex-end" : "flex-start"
                }}
              />
            </div>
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
                  onMoveAttempt={handleMoveAttempt}
                />
              )}
            </div>
          </div>

          {renderPlayerBar(bottomColor)}

          {gameState && (
            <FenBar
              currentFen={gameState.fen}
              disabled={botThinking}
              onLoadFen={handleLoadFen}
            />
          )}
        </main>

        <aside className="sidebar-column" aria-label="Analysis and move history">
          <CoachPanel gameState={gameState} lastSearchInfo={lastSearchInfo} />
          <MoveList history={gameState?.history ?? []} />
        </aside>
      </div>

      <PromotionDialog
        open={pendingPromotion !== null}
        color={pendingPromotion?.color ?? playerColor}
        onSelect={(piece) => {
          if (pendingPromotion) {
            const { from, to } = pendingPromotion;
            setPendingPromotion(null);
            void executePlayerMove(from, to, piece);
          }
        }}
        onCancel={() => setPendingPromotion(null)}
      />
    </div>
  );
}
