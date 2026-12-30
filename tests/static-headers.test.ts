import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("astro:middleware", () => ({ defineMiddleware: (fn: unknown) => fn }));

import { onRequest } from "../src/middleware";

type Handler = (context: { request: Request }, next: () => Promise<Response>) => Promise<Response>;

// Assets are served without the Worker, so public/_headers has to repeat what the middleware sets.
describe("static asset headers", () => {
  it("match the headers on rendered pages", async () => {
    const rules = readFileSync("public/_headers", "utf8").split("\n");
    expect(rules[0]).toBe("/*");
    const end = rules.indexOf("", 1);
    const assets = new Headers(
      rules
        .slice(1, end === -1 ? undefined : end)
        .filter(Boolean)
        .map((line) => {
          const at = line.indexOf(":");
          return [line.slice(0, at).trim(), line.slice(at + 1).trim()] as [string, string];
        }),
    );
    const page = await (onRequest as unknown as Handler)(
      { request: new Request("https://nullpages.aeglelabs.dev/") },
      async () => new Response("ok"),
    );

    for (const [name, value] of page.headers) {
      if (name !== "content-type") expect(assets.get(name), name).toBe(value);
    }
    expect(assets.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});
