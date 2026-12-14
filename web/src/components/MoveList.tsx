import { groupMovesByFullMove } from "../boardHelpers";
import { MoveRecordDto } from "../types";

interface MoveListProps {
  history: readonly MoveRecordDto[];
}

export function MoveList({ history }: MoveListProps) {
  const rows = groupMovesByFullMove(history);

  return (
    <section className="panel-card" aria-labelledby="move-history-heading">
      <div className="panel-card__header">
        <h2 id="move-history-heading" className="panel-card__title">
          Move History
        </h2>
        <span className="panel-card__meta">
          {history.length} {history.length === 1 ? "ply" : "plies"}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="empty-note">No moves played yet. Select a piece to begin.</p>
      ) : (
        <div className="move-table-scroll" tabIndex={0} role="region" aria-label="Move list">
          <table className="move-table">
            <caption className="visually-hidden">Chess moves in Standard Algebraic Notation</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">White</th>
                <th scope="col">Black</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.moveNumber}-${row.white?.ply ?? "none"}-${row.black?.ply ?? "none"}`}>
                  <th scope="row" className="move-table__num">
                    {row.moveNumber}.
                  </th>
                  <td
                    className={
                      row.white && row.white.ply === history.length
                        ? "move-table__cell move-table__cell--latest"
                        : "move-table__cell"
                    }
                  >
                    {row.white ? row.white.san : "..."}
                  </td>
                  <td
                    className={
                      row.black && row.black.ply === history.length
                        ? "move-table__cell move-table__cell--latest"
                        : "move-table__cell"
                    }
                  >
                    {row.black ? row.black.san : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
