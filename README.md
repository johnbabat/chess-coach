# Chess Coach

Chess Coach is an offline-first chess desktop/web workbench pairing a from-scratch TypeScript bitboard engine with an interactive board UI and a planned deterministic tactical coaching system.

Everything in this repository is built from scratch with **zero external chess rule/engine libraries** and **zero AI, LLM, or neural network models**. Position evaluation, move grading, and upcoming tactical explanations rely strictly on classical alpha-beta search and deterministic rule-based refutation/motif analysis.

## What Works Today (M0 Baseline)

- **From-scratch bitboard engine (`engine/`):**
  - 64-bit bitboards implemented with 32-bit typed-array `(lo, hi)` word pairs and mailbox lookup (`Uint32Array`, `Int8Array`, `Int16Array`) for fast, zero-allocation move generation in Node.js.
  - Complete FEN parser and serializer with strict position validation and descriptive errors.
  - Strictly legal move generator covering pins, double checks, castling transit-square attacks, en-passant discovered-check edge cases, all 4 promotion pieces, and SAN/UCI formatting.
  - Draw detection for 50-move rule, threefold repetition (64-bit SplitMix64 Zobrist position history), and insufficient material.
  - Perft verification suite and CLI (`perft` / `divide`) verified against published node counts for the starting position, Kiwipete, and standard edge-case test positions.
  - Baseline depth-3 material + piece-square table negamax alpha-beta opponent and local Node `node:http` JSON server (`127.0.0.1:8080`, zero runtime npm dependencies).
- **Interactive React + TypeScript UI (`web/`):**
  - Responsive dark/slate 8×8 board rendered with crisp inline SVG chess pieces and system fonts (no external network requests or CDN assets).
  - Click-to-move and drag-and-drop with legal move dots/capture rings, last-move highlight, check highlight, native `<dialog>` promotion picker, board flip, play as White or Black, SAN move history, captured pieces & material diff, FEN import/export bar, and undo/new game controls.
  - Evaluation bar and right-hand **Coach & Move Analysis** panel showing baseline search telemetry and the scoped M1–M3 coaching roadmap.

## Project Layout

```text
chess-coach/
├── LICENSE          # MIT License (Copyright (c) 2026 John Babatola)
├── README.md
├── ROADMAP.md       # Milestone plan (M0 complete; M1–M5 scoped)
├── engine/          # Pure TypeScript bitboard engine, Perft CLI & HTTP server
│   ├── src/
│   └── tests/
└── web/             # Vite + React + TypeScript frontend & Vitest tests
    ├── src/
    └── tests/
```

## Prerequisites

- **Node.js 22+** and **npm** (designed to build and run cleanly in offline/air-gapped environments with minimal dependencies).

## Running & Testing Locally

### 1. Engine Tests, Build, Perft CLI & Server

```bash
cd engine
npm install
npm test
npm run typecheck
npm run build

# Run Perft from the CLI (e.g. startpos depth 5 or custom FEN)
npm run perft -- 5
node dist/cli.js perft 4 "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"

# Start the local HTTP JSON server on http://127.0.0.1:8080
npm start
```

### 2. Web UI Tests, Build & Dev Server

In a second terminal (while the engine server is running on `127.0.0.1:8080`):

```bash
cd web
npm install
npm test
npm run typecheck
npm run build

# Start Vite dev server (proxies /api -> http://127.0.0.1:8080)
npm run dev
```

Open `http://localhost:5173` in your browser to play against the local engine.

## Local HTTP API Endpoints

- `GET /health` — Server and milestone status
- `GET /state` — Current FEN, legal moves (UCI + SAN), history, evaluation, captures, and game status
- `GET /moves` — Legal moves for the active position
- `POST /new` — Reset to the starting position (or optional `{ "fen": "..." }`)
- `POST /fen` — Load and validate a FEN position (`{ "fen": "..." }`)
- `POST /move` — Apply a player move (`{ "from": "e2", "to": "e4", "promotion"?: "q" }` or `uci` / `san`)
- `POST /bot-move` — Run alpha-beta search (`{ "depth"?: 3 }`) and apply the engine reply
- `POST /undo` — Undo `count` half-moves (`{ "count"?: 1 }`)

## License

MIT — see [LICENSE](./LICENSE).
