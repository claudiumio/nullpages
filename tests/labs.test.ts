import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { releases } from "../src/data/catalog";
import { labForModel } from "../src/data/labs";

describe("lab logos", () => {
  it("maps releases of every configured lab to an existing logo file and leaves unknown labs unmapped", () => {
    const book = JSON.parse(readFileSync(new URL("../src/data/lab-logos.json", import.meta.url), "utf8")) as {
      labs: Array<{ id: string; logo: string; match: string[] }>;
    };
    for (const lab of book.labs) {
      expect(existsSync(join(process.cwd(), "public", lab.logo)), lab.id).toBe(true);
    }
    const used = new Set<string>();
    for (const release of releases) {
      const lab = labForModel(release.baseModel);
      if (!lab) continue;
      used.add(lab.id);
      expect(existsSync(join(process.cwd(), "public", lab.logo)), release.baseModel).toBe(true);
    }
    expect(used).toEqual(new Set(book.labs.map((lab) => lab.id)));
    for (const baseModel of [
      "Amazon Ergo",
      "G4 MeroMero 26B A4B",
      "Gemma 4 31B",
      "Hy4",
      "Llama 3 70B",
      "MiniMax M3.1 Flash",
      "Mistral 5 Nano Preview",
      "Muse Glimmer 1.5 30B",
      "NeuralDaredevil 8B",
      "Ornith 1.5 9B",
    ]) {
      expect(labForModel(baseModel), baseModel).toBeNull();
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
