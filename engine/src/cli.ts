import { START_FEN, parseFen } from "./fen.js";
import { divide, perft } from "./perft.js";

function main(): void {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (cmd === "perft") {
    const depthArg = args[1];
    const depth = Number.parseInt(depthArg ?? "", 10);
    if (!Number.isInteger(depth) || depth < 1) {
      console.error("Usage: cli perft <depth> [fen]");
      process.exit(1);
    }
    const fen = args.slice(2).join(" ") || START_FEN;
    const board = parseFen(fen);
    const t0 = performance.now();
    const result = divide(board, depth);
    const elapsedMs = performance.now() - t0;
    for (const entry of result.entries) {
      console.log(`${entry.uci}: ${entry.nodes}`);
    }
    const nps = elapsedMs > 0 ? Math.round((result.total / elapsedMs) * 1000) : result.total;
    console.log(`\nNodes: ${result.total}`);
    console.log(`Time:  ${elapsedMs.toFixed(1)} ms (${nps.toLocaleString()} nps)`);
    return;
  }

  if (cmd === "perft-nodes") {
    const depth = Number.parseInt(args[1] ?? "", 10);
    const fen = args.slice(2).join(" ") || START_FEN;
    const board = parseFen(fen);
    const nodes = perft(board, depth);
    console.log(nodes);
    return;
  }

  console.error("Commands: perft <depth> [fen]");
  process.exit(1);
}

main();
