export type Direction = "d1" | "d2";

export const DISPLAY_LABEL: Record<Direction, string> = {
  d1: "Phosphor Ledger",
  d2: "Amber Mainframe",
};

export const DISPLAY_SHORT: Record<Direction, string> = {
  d1: "Phosphor",
  d2: "Amber",
};

export function viewHref(pathname: string, search: string, next: { dir: Direction }): string {
  const params = new URLSearchParams(search);
  params.delete("d");
  params.delete("compare");
  if (next.dir === "d2") params.set("d", "d2");
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
