import { describe, expect, it } from "vitest";
import { glitchDelay } from "../src/scripts/idle-glitch";

describe("idle glitch timing", () => {
  it("keeps delays inside the idle window", () => {
    expect(glitchDelay(() => 0)).toBe(2200);
    expect(glitchDelay(() => 0.5)).toBe(3700);
    expect(glitchDelay(() => 0.999999)).toBeLessThanOrEqual(5200);
  });
});
