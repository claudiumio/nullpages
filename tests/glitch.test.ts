import { describe, expect, it } from "vitest";
import { glitchDelay } from "../src/scripts/heading-glitch";

describe("heading glitch timing", () => {
  it("waits a few seconds between bursts", () => {
    expect(glitchDelay(() => 0)).toBe(2200);
    expect(glitchDelay(() => 0.5)).toBe(3700);
    expect(glitchDelay(() => 0.999999)).toBeLessThanOrEqual(5200);
  });
});
