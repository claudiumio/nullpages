import { describe, expect, it } from "vitest";
import { glitchDelay } from "../src/scripts/idle-glitch";
import { nextCommandIndex } from "../src/scripts/idle-terminal";

describe("idle glitch timing", () => {
  it("keeps delays inside the idle window", () => {
    expect(glitchDelay(() => 0)).toBe(2200);
    expect(glitchDelay(() => 0.5)).toBe(3700);
    expect(glitchDelay(() => 0.999999)).toBeLessThanOrEqual(5200);
  });

  it("picks a different terminal command each time", () => {
    expect(nextCommandIndex(0)).toBe(-1);
    expect(nextCommandIndex(1, 0, () => 0.9)).toBe(0);
    for (const r of [0, 0.25, 0.5, 0.999999]) {
      const next = nextCommandIndex(4, 1, () => r);
      expect(next).not.toBe(1);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(4);
    }
  });
});
