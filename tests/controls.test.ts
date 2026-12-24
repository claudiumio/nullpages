import { describe, expect, it } from "vitest";
import { DISPLAY_LABEL, DISPLAY_SHORT, viewHref } from "../src/display";

describe("direction controls URL helpers", () => {
  it("uses the merged visible labels while keeping the d1 and d2 query values", () => {
    expect(DISPLAY_LABEL).toEqual({ d1: "Phosphor Ledger", d2: "Amber Mainframe" });
    expect(DISPLAY_SHORT).toEqual({ d1: "Phosphor", d2: "Amber" });
  });

  it("preserves query state while switching direction and dropping retired compare", () => {
    expect(viewHref("/models/kimi", "", { dir: "d1" })).toBe("/models/kimi");
    expect(viewHref("/models/kimi", "?d=d2", { dir: "d1" })).toBe("/models/kimi");
    expect(viewHref("/models/kimi", "?d=d1", { dir: "d2" })).toBe("/models/kimi?d=d2");
    expect(viewHref("/models/kimi", "?deprecated=1&d=d2&compare=1", { dir: "d2" })).toBe(
      "/models/kimi?deprecated=1&d=d2",
    );
    expect(viewHref("/models/kimi", "?deprecated=1&d=d2", { dir: "d1" })).toBe("/models/kimi?deprecated=1");
    expect(viewHref("/", "?q=Kimi&d=d2&compare=1", { dir: "d1" })).toBe("/?q=Kimi");
  });
});
