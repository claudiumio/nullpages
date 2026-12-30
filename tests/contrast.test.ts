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

function mix(front: string, back: string, share: number): string {
  const channel = (hex: string, at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  const channels = [1, 3, 5].map((at) =>
    Math.round(channel(front, at) * share + channel(back, at) * (1 - share)),
  );
  return `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

describe("theme tokens and AA contrast", () => {
  it("CRT-09 (d1) is a dark green-phosphor terminal and VT-52 (d2) stays a dark amber CRT", () => {
    for (const dir of ["d1", "d2"] as const) {
      expect(luminance(tokens(dir).bg)).toBeLessThan(0.02);
    }
    const d1 = tokens("d1");
    const green = Number.parseInt(d1.accent.slice(3, 5), 16);
    const red = Number.parseInt(d1.accent.slice(1, 3), 16);
    expect(green).toBeGreaterThan(red * 1.5);
  });

  it("renders scanlines below content on both terminals", () => {
    expect(css).toContain(".dir-scope::before");
    expect(css).not.toContain('.dir-scope[data-dir="d2"]::before');
    expect(tokens("d1").scan).not.toBe("none");
  });

  it("splits model names and the brand into magenta and cyan on hover", () => {
    for (const selector of [".model-card:hover .model-name", ".brand:hover"]) {
      const rule = css.slice(css.indexOf(`${selector} {`)).split("}")[0];
      expect(rule, selector).toContain("rgba(255, 0, 200");
      expect(rule, selector).toContain("rgba(0, 255, 255");
    }
  });

  it("never dims the letter index with opacity, so empty letters keep the muted color's AA contrast", () => {
    const rules = css.match(/\.thumb[^{}]*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule).not.toContain("opacity");
  });

  for (const dir of ["d1", "d2"] as const) {
    it(`${dir} keeps the fallback model initial at large-text contrast`, () => {
      const t = tokens(dir);
      const token = css.match(/\.model-initial \{[^}]*color: var\(--([a-z0-9-]+)\)/)?.[1];
      expect(token, "model-initial color token").toBeTruthy();
      expect(contrast(t[token as string], t.panel), "initial on panel").toBeGreaterThanOrEqual(3);
    });

    it(`${dir} keeps text, muted, links and promo accents at AA or better`, () => {
      const t = tokens(dir);
      for (const surface of ["bg", "panel", "panel-2"]) {
        expect(contrast(t.text, t[surface]), `text on ${surface}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t.muted, t[surface]), `muted on ${surface}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t.accent, t[surface]), `accent on ${surface}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t["accent-2"], t[surface]), `accent-2 (promo) on ${surface}`).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(
          contrast(t["control-border"], t[surface]),
          `control border on ${surface}`,
        ).toBeGreaterThanOrEqual(3);
      }
      expect(contrast(t.ink, t.accent), "button text on accent fill").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t["accent-2"]), "promo badge text on accent-2 fill").toBeGreaterThanOrEqual(4.5);
    });

    it(`${dir} keeps the host title band readable`, () => {
      const t = tokens(dir);
      const share = Number(css.match(/\.tile-head \{[^}]*var\(--accent\) (\d+)%/)?.[1]) / 100;
      const band = mix(t.accent, t.panel, share);
      expect(contrast(t.text, band), "text on the band").toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.muted, band), "muted on the band").toBeGreaterThanOrEqual(4.5);
    });

    it(`${dir} keeps every offer tag label readable`, () => {
      const t = tokens(dir);
      expect(contrast(t["tag-ink"], t["tag-sub"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["tag-ink"], t["tag-payg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["tag-ink"], t["tag-free"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["tag-ink"], t["tag-chat"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["tag-ink"], mixWithBlack(t["tag-chat"], 0.22))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
