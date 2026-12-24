import type { Listing } from "./types";

export function priceNumber(value: string | undefined): number {
  if (!value) return Number.POSITIVE_INFINITY;
  if (/^\s*free\b/i.test(value)) return 0;
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

export function listingsCheapestFirst(listings: Listing[]): Listing[] {
  return [...listings].sort((a, b) => {
    const aToken = Boolean(a.price.input);
    const bToken = Boolean(b.price.input);
    if (aToken !== bToken) return aToken ? -1 : 1;
    if (aToken) {
      const byInput = priceNumber(a.price.input) - priceNumber(b.price.input);
      if (byInput !== 0) return byInput;
      const byOutput = priceNumber(a.price.output) - priceNumber(b.price.output);
      if (byOutput !== 0) return byOutput;
    } else {
      const byHeadline = priceNumber(a.price.headline) - priceNumber(b.price.headline);
      if (byHeadline !== 0) return byHeadline;
    }
    return a.host.localeCompare(b.host, "en") || a.type.localeCompare(b.type, "en");
  });
}
