import { type Direction, viewHref } from "../display";

function stateFromUrl(): Direction {
  return new URLSearchParams(window.location.search).get("d") === "d2" ? "d2" : "d1";
}

function apply(nextDir: Direction, historyMode: "push" | "none"): void {
  const root = document.documentElement;
  const main = document.querySelector<HTMLElement>("main.dir-scope");
  root.dataset.dir = nextDir;
  if (main) main.dataset.dir = nextDir;

  for (const form of document.querySelectorAll<HTMLFormElement>(".dir-search, .rail-form")) {
    const dirInput = form.querySelector<HTMLInputElement>('input[name="d"]');
    if (dirInput) dirInput.value = nextDir;
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (main && !reduced && historyMode !== "none") {
    main.classList.remove("is-glitching");
    void main.offsetWidth;
    main.classList.add("is-glitching");
    window.setTimeout(() => main.classList.remove("is-glitching"), 260);
  }

  const href = viewHref(window.location.pathname, window.location.search, { dir: nextDir });
  const url = new URL(href, window.location.origin);
  url.hash = window.location.hash;
  if (historyMode === "push" && url.href !== window.location.href)
    history.pushState({ dir: nextDir }, "", url);

  for (const a of document.querySelectorAll<HTMLAnchorElement>("main a[href], a.brand")) {
    const raw = a.getAttribute("href") ?? "";
    if (!raw.startsWith("/")) continue;
    const target = new URL(raw, window.location.origin);
    a.href = viewHref(target.pathname, target.search, { dir: nextDir }) + target.hash;
  }

  for (const a of document.querySelectorAll<HTMLAnchorElement>(".controls a[data-dir]")) {
    const linkDir: Direction = a.dataset.dir === "d2" ? "d2" : "d1";
    a.href = viewHref(window.location.pathname, window.location.search, { dir: linkDir });
    if (linkDir === nextDir) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
}

function start(): void {
  apply(stateFromUrl(), "none");
  window.addEventListener("popstate", () => apply(stateFromUrl(), "none"));
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>(".controls a[data-dir]");
    if (!link) return;
    event.preventDefault();
    apply(link.dataset.dir === "d2" ? "d2" : "d1", "push");
  });
}

start();
