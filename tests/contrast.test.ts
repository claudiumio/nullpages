import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");

function tokens(dir: "d1" | "d2"): Record<string, string> {
  const start = css.indexOf(`.dir-scope[data-dir="${dir}"]`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const block = css.slice(open + 1, close);
  const found: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    found[match[1]] = match[2].trim();
  }
  return found;
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

function mixWithBlack(hex: string, amount: number): string {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((offset) =>
    Math.round(Number.parseInt(value.slice(offset, offset + 2), 16) * (1 - amount)),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

describe("direction tokens and AA contrast", () => {
  for (const dir of ["d1", "d2"] as const) {
    it(`${dir} keeps data text at AA or better`, () => {
      const t = tokens(dir);
      expect(contrast(t.text, t.bg), "text on bg").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.text, t.panel), "text on panel").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.text, t["panel-2"]), "text on panel-2").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.muted, t.panel), "muted on panel").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.muted, t["panel-2"]), "muted on panel-2").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accent, t.panel), "accent on panel").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["accent-2"], t["panel-2"]), "accent-2 on panel-2").toBeGreaterThanOrEqual(4.5);
    });

    it(`${dir} keeps every offer tag label readable`, () => {
      const t = tokens(dir);
      expect(contrast(t.ink, t["tag-sub"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t["tag-payg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t["tag-free"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t["tag-chat"])).toBeGreaterThanOrEqual(4.5);
      // chat only carries a 22% black hatch over the solid fill; keep AA at its darkest stripe.
      expect(contrast(t.ink, mixWithBlack(t["tag-chat"], 0.22))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
