import { evalToWhitePercent, formatEvalScore } from "../boardHelpers";
import { GameStateDto } from "../types";

interface CoachPanelProps {
  gameState: GameStateDto | null;
  lastSearchInfo: {
    san: string | null;
    depth: number;
    nodes: number;
  } | null;
}

function describeAdvantage(evalCp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    if (mateIn === 0) return "Checkmate";
    return mateIn > 0 ? `White forces mate in ${mateIn}` : `Black forces mate in ${Math.abs(mateIn)}`;
  }
  if (Math.abs(evalCp) < 40) return "Roughly equal position";
  if (evalCp >= 300) return "White has a decisive advantage";
  if (evalCp >= 100) return "White is clearly better";
  if (evalCp >= 40) return "White has a slight edge";
  if (evalCp <= -300) return "Black has a decisive advantage";
  if (evalCp <= -100) return "Black is clearly better";
  return "Black has a slight edge";
}

export function CoachPanel({ gameState, lastSearchInfo }: CoachPanelProps) {
  const evalCp = gameState?.evalCp ?? 0;
  const mateIn = gameState?.mateIn ?? null;
  const evalLabel = formatEvalScore(evalCp, mateIn);
  const whitePct = evalToWhitePercent(evalCp, mateIn);

  return (
    <section className="panel-card" aria-labelledby="coach-heading">
      <div className="panel-card__header">
        <h2 id="coach-heading" className="panel-card__title">
          Coach &amp; Move Analysis
        </h2>
        <span className="eval-badge">{evalLabel}</span>
      </div>

      <div className="eval-summary">
        <div
          className="eval-hbar"
          role="meter"
          aria-label="Position evaluation"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(whitePct)}
        >
          <div className="eval-hbar__white" style={{ width: `${whitePct}%` }} />
        </div>
        <p className="eval-caption">{describeAdvantage(evalCp, mateIn)}</p>
      </div>

      {lastSearchInfo && lastSearchInfo.san && (
        <dl className="search-stats">
          <div>
            <dt>Engine reply</dt>
            <dd>{lastSearchInfo.san}</dd>
          </div>
          <div>
            <dt>Depth</dt>
            <dd>{lastSearchInfo.depth} ply</dd>
          </div>
          <div>
            <dt>Nodes</dt>
            <dd>{lastSearchInfo.nodes.toLocaleString()}</dd>
          </div>
        </dl>
      )}

      <div className="coach-placeholder">
        <h3 className="coach-placeholder__title">M0 Baseline Active</h3>
        <p className="coach-placeholder__text">
          Moves are evaluated by a classical depth-3 material + piece-square alpha-beta search
          running locally with zero AI/ML models.
        </p>
        <ul className="coach-roadmap-list">
          <li>
            <strong>M1:</strong> Magic bitboards, transposition table, PVS, and quiescence/SEE search
          </li>
          <li>
            <strong>M2:</strong> Multi-PV move grading &amp; deterministic tactical motif detection
            (forks, pins, skewers, hanging pieces, discovered attacks, mate threats)
          </li>
          <li>
            <strong>M3:</strong> Live hint toggle, interactive{" "}
            <em>&ldquo;Why was this wrong? / Punish this mistake&rdquo;</em> refutation lines, and
            switch-sides drills
          </li>
        </ul>
      </div>
    </section>
  );
}
