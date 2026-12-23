import { viewHref } from "../display";

const RESULTS_KEY = "nullpages:results";

function start(): void {
  const search = document.querySelector<HTMLInputElement>("#directory-q");
  const hint = document.querySelector<HTMLElement>(".search__key");
  if (search && hint) {
    hint.hidden = false;
    document.addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as Element).closest("input, select, textarea")) return;
      event.preventDefault();
      search.focus();
      search.select();
    });
  }

  const tabs = document.querySelector<HTMLElement>(".tabs");
  const tab = tabs?.querySelector<HTMLElement>("[aria-current]");
  if (tabs && tab) {
    const offset = tab.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
    tabs.scrollLeft += offset - (tabs.clientWidth - tab.offsetWidth) / 2;
  }

  const bar = document.querySelector<HTMLElement>(".jump");
  const jumps = [...(bar?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
  if (bar && jumps.length > 0) {
    let current: HTMLAnchorElement | undefined;
    const oneColumn = window.matchMedia("(max-width: 700px)");
    const mark = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      // Side-by-side tiles have no single current host; there :target outlines the chosen one.
      const next = !oneColumn.matches
        ? undefined
        : atEnd
          ? jumps.at(-1)
          : jumps.findLast((link) => {
              const target = document.getElementById(link.hash.slice(1));
              return target !== null && target.getBoundingClientRect().top <= window.innerHeight * 0.35;
            });
      if (next === current) return;
      current?.removeAttribute("aria-current");
      next?.setAttribute("aria-current", "location");
      current = next;
      if (next) {
        const offset = next.getBoundingClientRect().left - bar.getBoundingClientRect().left;
        bar.scrollLeft += offset - (bar.clientWidth - next.offsetWidth) / 2;
      } else bar.scrollLeft = 0;
    };
    mark();
    window.addEventListener("scroll", mark, { passive: true });
  }

  const crumb = document.querySelector<HTMLAnchorElement>(".crumb");
  try {
    if (search) {
      const save = () => sessionStorage.setItem(RESULTS_KEY, location.search);
      save();
      window.addEventListener("pageshow", save);
    }
    const results = sessionStorage.getItem(RESULTS_KEY);
    if (!crumb || !results) return;
    const dir = document.documentElement.dataset.dir === "d2" ? "d2" : "d1";
    const href = viewHref("/", results, { dir });
    if (href === viewHref("/", "", { dir })) return;
    crumb.href = `${href}#browse`;
    const label = crumb.querySelector("span");
    if (label) label.textContent = "back to results";
  } catch {
    // Storage can be blocked; the server-rendered link still works.
  }
}

start();
