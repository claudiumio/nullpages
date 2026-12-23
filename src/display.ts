export type Direction = "d1" | "d2";

export const DISPLAY_LABEL: Record<Direction, string> = {
  d1: "CRT-09 (green)",
  d2: "VT-52 (amber)",
};

export const DISPLAY_SHORT: Record<Direction, string> = {
  d1: "CRT-09",
  d2: "VT-52",
};

export function viewHref(pathname: string, search: string, next: { dir: Direction }): string {
  const params = new URLSearchParams(search);
  params.delete("d");
  params.delete("compare");
  if (next.dir === "d2") params.set("d", "d2");
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
