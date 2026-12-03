import { Board } from "./board.js";
import { MAX_MOVES_PER_POS, generateLegalMoves } from "./movegen.js";
import { moveToUci } from "./types.js";

const MAX_PERFT_DEPTH = 32;
const PERFT_STACK: Uint32Array[] = Array.from(
  { length: MAX_PERFT_DEPTH },
  () => new Uint32Array(MAX_MOVES_PER_POS)
);

function perftRecursive(board: Board, depth: number, stackIndex: number): number {
  if (depth <= 0) {
    return 1;
  }
  const buf = PERFT_STACK[stackIndex];
  const count = generateLegalMoves(board, buf, 0);
  if (depth === 1) {
    return count;
  }

  let nodes = 0;
  for (let i = 0; i < count; i++) {
    board.makeMove(buf[i]);
    nodes += perftRecursive(board, depth - 1, stackIndex + 1);
    board.unmakeMove();
  }
  return nodes;
}

export function perft(board: Board, depth: number): number {
  if (depth < 0 || !Number.isInteger(depth)) {
    throw new Error(`Invalid perft depth: ${depth}`);
  }
  if (depth >= MAX_PERFT_DEPTH) {
    throw new Error(`Perft depth ${depth} exceeds max supported depth ${MAX_PERFT_DEPTH - 1}`);
  }
  return perftRecursive(board, depth, 0);
}

export interface DivideEntry {
  uci: string;
  nodes: number;
}

export function divide(board: Board, depth: number): { entries: DivideEntry[]; total: number } {
  if (depth < 1 || !Number.isInteger(depth)) {
    throw new Error(`Divide depth must be >= 1, got ${depth}`);
  }
  const buf = PERFT_STACK[0];
  const count = generateLegalMoves(board, buf, 0);
  const entries: DivideEntry[] = [];
  let total = 0;

  for (let i = 0; i < count; i++) {
    const move = buf[i];
    let nodes = 1;
    if (depth > 1) {
      board.makeMove(move);
      nodes = perftRecursive(board, depth - 1, 1);
      board.unmakeMove();
    }
    entries.push({ uci: moveToUci(move), nodes });
    total += nodes;
  }

  entries.sort((a, b) => a.uci.localeCompare(b.uci));
  return { entries, total };
}
