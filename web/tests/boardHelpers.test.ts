import { describe, expect, it } from "vitest";
import {
  START_FEN,
  evalToWhitePercent,
  formatEvalScore,
  getSquareDisplayInfo,
  parseFenPlacement
} from "../src/boardHelpers";

describe("boardHelpers", () => {
  it("parses starting FEN placement accurately", () => {
    const placement = parseFenPlacement(START_FEN);
    expect(placement["e1"]).toBe("K");
    expect(placement["e8"]).toBe("k");
    expect(placement["a2"]).toBe("P");
    expect(placement["d7"]).toBe("p");
    expect(placement["e4"]).toBeUndefined();
  });

  it("maps visual grid coordinates for White and Black orientations", () => {
    const topLeftWhite = getSquareDisplayInfo(0, "w");
    expect(topLeftWhite.square).toBe("a8");
    expect(topLeftWhite.isDark).toBe(false);
    expect(topLeftWhite.rankLabel).toBe("8");

    const bottomRightWhite = getSquareDisplayInfo(63, "w");
    expect(bottomRightWhite.square).toBe("h1");
    expect(bottomRightWhite.isDark).toBe(false);
    expect(bottomRightWhite.fileLabel).toBe("h");

    const topLeftBlack = getSquareDisplayInfo(0, "b");
    expect(topLeftBlack.square).toBe("h1");
    expect(topLeftBlack.rankLabel).toBe("1");
  });

  it("formats centipawn and mate scores cleanly", () => {
    expect(formatEvalScore(0, null)).toBe("0.00");
    expect(formatEvalScore(135, null)).toBe("+1.35");
    expect(formatEvalScore(-250, null)).toBe("-2.50");
    expect(formatEvalScore(99_999, 2)).toBe("+M2");
    expect(formatEvalScore(-99_999, -1)).toBe("-M1");
    expect(evalToWhitePercent(0, null)).toBe(50);
    expect(evalToWhitePercent(100_000, 1)).toBe(98);
    expect(evalToWhitePercent(-100_000, -1)).toBe(2);
  });
});
