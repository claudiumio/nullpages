import { type MouseEvent, useCallback, useEffect, useState } from "react";
import { DISPLAY_LABEL, DISPLAY_SHORT, type Direction, viewHref } from "../display";

interface Props {
  dir: Direction;
  pathname: string;
  search: string;
}

function stateFromUrl(): { dir: Direction; pathname: string; search: string } {
  return {
    dir: new URLSearchParams(window.location.search).get("d") === "d2" ? "d2" : "d1",
    pathname: window.location.pathname,
    search: window.location.search,
  };
}

export default function DirectionControls({
  dir: initialDir,
  pathname: initialPathname,
  search: initialSearch,
}: Props) {
  const [state, setState] = useState({ dir: initialDir, pathname: initialPathname, search: initialSearch });

  const apply = useCallback((nextDir: Direction, historyMode: "push" | "none") => {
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

    setState({
      dir: nextDir,
      pathname: window.location.pathname,
      search: window.location.search,
    });
  }, []);

  useEffect(() => {
    const initial = stateFromUrl();
    apply(initial.dir, "none");
    const onPop = () => apply(stateFromUrl().dir, "none");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [apply]);

  const onSelect = (event: MouseEvent<HTMLAnchorElement>, dir: Direction) => {
    // Modified clicks belong to the browser: new tab, new window, download.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    apply(dir, "push");
  };

  return (
    <nav className="controls" aria-label="Appearance">
      <span className="visually-hidden">Appearance</span>
      <a
        href={viewHref(state.pathname, state.search, { dir: "d1" })}
        title={DISPLAY_LABEL.d1}
        aria-current={state.dir === "d1" ? "true" : undefined}
        onClick={(event) => onSelect(event, "d1")}
      >
        {DISPLAY_SHORT.d1}
      </a>
      <a
        href={viewHref(state.pathname, state.search, { dir: "d2" })}
        title={DISPLAY_LABEL.d2}
        aria-current={state.dir === "d2" ? "true" : undefined}
        onClick={(event) => onSelect(event, "d2")}
      >
        {DISPLAY_SHORT.d2}
      </a>
    </nav>
  );
}
