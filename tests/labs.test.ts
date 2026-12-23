import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { releases } from "../src/data/catalog";
import { labForModel } from "../src/data/labs";

describe("lab logos", () => {
  it("maps every listed release to a lab with a logo file", () => {
    for (const release of releases) {
      const lab = labForModel(release.baseModel);
      expect(lab, release.baseModel).not.toBeNull();
      if (!lab) continue;
      expect(existsSync(join(process.cwd(), "public", lab.logo)), release.baseModel).toBe(true);
    }
  });

  it("maps future models of the same lab without touching the book", () => {
    expect(labForModel("DeepSeek V9")?.id).toBe("deepseek");
    expect(labForModel("GLM 6")?.id).toBe("zai");
    expect(labForModel("Qwen5 70B")?.id).toBe("qwen");
    expect(labForModel("MiMo V9")?.id).toBe("xiaomi");
  });

  it("returns null for unknown labs and has no duplicate prefixes", () => {
    expect(labForModel("Mystery 9B")).toBeNull();
    expect(labForModel("")).toBeNull();
    const data = JSON.parse(readFileSync(new URL("../src/data/lab-logos.json", import.meta.url), "utf8"));
    const prefixes = data.labs.flatMap((l: { match: string[] }) => l.match.map((m) => m.toLowerCase()));
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });
});
