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

  const crumb = document.querySelector<HTMLAnchorElement>(".crumb");
  try {
    if (search) sessionStorage.setItem(RESULTS_KEY, location.search);
    const results = sessionStorage.getItem(RESULTS_KEY);
    if (!crumb || !results) return;
    const dir = document.documentElement.dataset.dir === "d2" ? "d2" : "d1";
    const href = viewHref("/", results, { dir });
    if (href === viewHref("/", "", { dir })) return;
    crumb.href = `${href}#browse`;
    crumb.textContent = "← back to results";
  } catch {
    // Storage can be blocked; the server-rendered link still works.
  }
}

start();
