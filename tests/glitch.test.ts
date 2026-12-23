import { describe, expect, it } from "vitest";
import { glitchDelay } from "../src/scripts/idle-glitch";
import { terminalLineCap } from "../src/scripts/idle-terminal";

describe("idle glitch timing", () => {
  it("keeps delays inside the idle window", () => {
    expect(glitchDelay(() => 0)).toBe(2200);
    expect(glitchDelay(() => 0.5)).toBe(3700);
    expect(glitchDelay(() => 0.999999)).toBeLessThanOrEqual(5200);
  });

  it("fits the terminal line count to the viewport", () => {
    expect(terminalLineCap(320, 568)).toBe(1);
    expect(terminalLineCap(390, 844)).toBe(2);
    expect(terminalLineCap(1280, 900)).toBe(3);
  });
});
