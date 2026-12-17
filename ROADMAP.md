# Chess Coach Roadmap

Chess Coach is developed in incremental milestones built purely on classical search and deterministic tactical/positional analysis (no external chess rules libraries, LLMs, or neural networks).

---

## [x] M0 — Playable Baseline Foundation

Goal: Stand up an authentic, verifiable from-scratch TypeScript chess engine and interactive web UI playable end-to-end against a basic computer opponent.

- **Engine (`engine/`):**
  - Typed-array 64-bit `(lo, hi)` bitboard representation, mailbox, castling rights, en passant, clocks, and draw checks (50-move, threefold repetition, insufficient material).
  - Strict FEN parser/serializer with validation error messages.
  - Strictly legal move generator (leaping tables, directional sliding rays, pins, double check, castling transit safety, en-passant discovered checks, promotions) plus SAN/UCI formatting.
  - Perft verification module and CLI runner.
  - Basic material + piece-square table negamax alpha-beta search (depth 3) and zero-dependency `node:http` JSON server on `127.0.0.1:8080`.
- **Web UI (`web/`):**
  - Vite + React + TypeScript dark/slate board with inline SVG pieces, click-to-move + drag-and-drop, legal target indicators, promotion `<dialog>`, board flip, play as White/Black, SAN move history, captured pieces/material diff, FEN bar, undo/new game, and M0 Coach & Move Analysis placeholder panel.
- **Done when:**
  - `engine/` passes `npm test` (including Perft depths 1–4 startpos, depths 1–3 Kiwipete, depths 1–5 Position 3, and search/HTTP API tests) and `npm run build` with zero errors.
  - `web/` passes `npm test` and `npm run build` with zero errors and plays full games against the local engine server.

---

## [ ] M1 — High-Performance Bitboard Search Engine

Goal: Upgrade the baseline depth-3 responder into a strong, fast classical search engine suitable for real tactical analysis and multi-PV evaluation.

- **Scope:**
  - Replace directional ray scans with precomputed **magic bitboards** for rook and bishop sliding attacks.
  - Add Zobrist-keyed **transposition table** (exact, lower, upper bounds + best-move hints).
  - Implement **iterative deepening** with aspiration windows, **Principal Variation Search (PVS)**, check extensions, and **quiescence search** with **Static Exchange Evaluation (SEE)** to eliminate horizon blunders.
  - Improve move ordering using TT move, MVV-LVA, **killer moves**, and **history heuristic**.
  - Upgrade evaluation to **tapered midgame/endgame PSTs**, mobility, pawn structure (passed, isolated, doubled pawns), and king safety.
- **Done when:**
  - Startpos Perft depth 6 (`119,060,324` nodes) and Kiwipete depth 4 (`4,085,603` nodes) match published counts in CLI verification.
  - Engine solves at least 85% of the Win-at-Chess (WAC) 300-position tactical test suite within fixed per-position time/node budgets in automated regression tests.

---

## [ ] M2 — Multi-PV Move Grading & Deterministic Tactical Motif Engine

Goal: Build the deterministic analysis core that grades every player move and identifies concrete tactical motifs without heuristics guessing or false explanations.

- **Scope:**
  - **Multi-PV search** comparing the played move against top engine lines to classify moves (`Best`, `Good`, `Inaccuracy`, `Mistake`, `Blunder`) by exact centipawn/win-probability loss.
  - **Counterfactual PV & attack-map analyzer** verifying tactical motifs strictly from search PV lines and board attack/pin/defender bitboards:
    - Forks (double attacks on higher-value or undefended targets)
    - Absolute and relative pins
    - Skewers
    - Hanging / under-defended pieces (verified via SEE)
    - Discovered attacks and discovered checks
    - Trapped pieces (zero safe squares verified via attack maps + SEE)
    - Overloaded defenders (single defender tied to two critical duties in PV)
    - Forced mate threats
  - Structured, deterministic JSON explanation payload tying every claimed motif directly to exact squares, pieces, and PV refutation moves.
- **Done when:**
  - Curated regression suite of 100+ annotated tactical positions verifies motif detection precision (zero false motif claims on quiet or non-matching positions) and accurate centipawn-loss grading.

---

## [ ] M3 — Interactive Coaching Loop

Goal: Surface deterministic tactical insights interactively in the UI so players learn *why* a move failed and practice punishing mistakes.

- **Scope:**
  - Live **Next-Best-Move Hint** toggle (rendering board arrow + deterministic reason summary without spoiling unless requested).
  - Clickable **"Why was this a wrong move?"** punishment line stepper in the Coach panel (stepping through the engine's refutation PV on the board with highlighted tactical squares/arrows).
  - **"Switch sides to punish your mistake"** interactive drill mode that flips control so the player must find the winning refutation move(s) against the engine.
- **Done when:**
  - End-to-end UI + engine workflow tests confirm hints, refutation PV stepping (forward/back/reset to game), and switch-sides punishment drills work seamlessly for inaccuracies, mistakes, and blunders.

---

## [ ] M4 — PGN Game Review, Opening Book & Personal Blunder Puzzles

Goal: Support full post-game review and automatic training drills generated from the player's own mistakes.

- **Scope:**
  - **PGN parser and exporter** with a multi-game review timeline (accuracy summary, eval graph across plies, and jump-to-critical-moment navigation).
  - Compact **offline opening book** (polyglot/ECO-style deterministic lookup table bundled locally) reporting first book deviation and named opening lines.
  - **Automatic puzzle generator**: extracts player blunders from reviewed games where a single winning refutation line stands cleanly above alternatives (verified via Multi-PV gap >= 150 cp) and saves them as local single-solution tactical drills.
- **Done when:**
  - Standard PGN games import/export cleanly, opening deviations display accurate ECO names offline, and generated puzzles pass uniqueness validation (1 clear best move per puzzle ply).

---

## [ ] M5 — Calibrated Bot Strength Tiers, Clocks & E2E Suite

Goal: Complete the user-facing play modes and full-stack verification.

- **Scope:**
  - **Calibrated strength tiers** (e.g., Beginner, Casual, Club, Strong) implemented deterministically via controlled search depth/node limits, deliberate inaccuracy bands (top-N Multi-PV bounded selection), and eval noise parameters.
  - Configurable **chess clocks** (Fischer increment and sudden-death time controls) with clean flag/timeout handling.
  - Full **Playwright end-to-end test suite** exercising new game, player vs bot completion, promotion modal, FEN/PGN load, coaching refutation stepper, and clock expiration.
- **Done when:**
  - Automated self-play calibration ladders demonstrate statistically monotonic win-rate separation across all strength tiers, and the Playwright E2E suite passes headlessly against the compiled server and built frontend.
