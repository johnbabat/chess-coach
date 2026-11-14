import { describe, expect, it } from "vitest";
import { ENGINE_MILESTONE, ENGINE_NAME } from "../src/index.js";

describe("engine scaffold", () => {
  it("exposes package metadata", () => {
    expect(ENGINE_NAME).toBe("chess-coach-engine");
    expect(ENGINE_MILESTONE).toBe("M0");
  });
});
