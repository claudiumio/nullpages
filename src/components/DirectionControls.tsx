import { useCallback, useEffect, useState } from "react";

export type Direction = "d1" | "d2";

interface Props {
  dir: Direction;
  compare: boolean;
}

interface State {
  dir: Direction;
  compare: boolean;
}

const DIR_LABEL: Record<Direction, string> = {
  d1: "D1 — Phosphor Ledger",
  d2: "D2 — Amber Mainframe",
};

function stateFromUrl(): State {
  const params = new URLSearchParams(window.location.search);
  return {
    dir: params.get("d") === "d2" ? "d2" : "d1",
    compare: params.get("compare") === "1",
  };
}

export default function DirectionControls({ dir: initialDir, compare: initialCompare }: Props) {
  const [state, setState] = useState<State>({ dir: initialDir, compare: initialCompare });

  const apply = useCallback(
    (nextDir: Direction, nextCompare: boolean, historyMode: "push" | "replace" | "none") => {
      const root = document.documentElement;
      const panels = document.getElementById("panels");
      const panelA = document.getElementById("panel-a");
      if (!panels || !panelA) return;

      let panelB = document.getElementById("panel-b");

      if (nextCompare) {
        if (!panelB) {
          panelB = document.createElement("section");
          panelB.className = "panel dir-scope";
          panelB.id = "panel-b";
          panelB.setAttribute("aria-label", DIR_LABEL.d2);

          const caption = document.createElement("p");
          caption.className = "panel-caption";
          caption.textContent = DIR_LABEL.d2;

          const page = document.createElement("div");
          page.className = "page";
          const pageA = panelA.querySelector(".page");
          if (pageA) {
            page.innerHTML = pageA.innerHTML;
            const renamed = new Map<string, string>();
            for (const el of page.querySelectorAll<HTMLElement>("[id]")) {
              renamed.set(el.id, `${el.id}-b`);
              el.id = `${el.id}-b`;
            }
            for (const el of page.querySelectorAll<HTMLElement>("[aria-labelledby]")) {
              const ids = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/);
              el.setAttribute("aria-labelledby", ids.map((id) => renamed.get(id) ?? id).join(" "));
            }
          }

          panelB.append(caption, page);
          panels.appendChild(panelB);
        }
        if (!panelA.querySelector(":scope > .panel-caption")) {
          const captionA = document.createElement("p");
          captionA.className = "panel-caption";
          captionA.textContent = DIR_LABEL.d1;
          panelA.prepend(captionA);
        }
        panelA.dataset.dir = "d1";
        panelA.setAttribute("aria-label", DIR_LABEL.d1);
        panelB.dataset.dir = "d2";
        panelB.setAttribute("aria-label", DIR_LABEL.d2);
        panels.dataset.compare = "true";
      } else {
        panelA.dataset.dir = nextDir;
        panelA.removeAttribute("aria-label");
        panelA.querySelector(":scope > .panel-caption")?.remove();
        panelB?.remove();
        panels.dataset.compare = "false";
      }

      root.dataset.dir = nextDir;
      root.dataset.compare = nextCompare ? "true" : "false";

      for (const form of panels.querySelectorAll<HTMLFormElement>(".dir-search")) {
        const dirInput = form.querySelector<HTMLInputElement>('input[name="d"]');
        if (dirInput) dirInput.value = nextDir;
        let compareInput = form.querySelector<HTMLInputElement>('input[name="compare"]');
        if (nextCompare) {
          if (!compareInput) {
            compareInput = document.createElement("input");
            compareInput.type = "hidden";
            compareInput.name = "compare";
            form.appendChild(compareInput);
          }
          compareInput.value = "1";
        } else {
          compareInput?.remove();
        }
      }
      const clearHref = nextCompare
        ? `/?compare=1${nextDir === "d2" ? "&d=d2" : ""}`
        : nextDir === "d2"
          ? "/?d=d2"
          : "/";
      for (const clear of panels.querySelectorAll<HTMLAnchorElement>(".dir-search-clear")) {
        clear.href = clearHref;
      }

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduced && historyMode !== "none") {
        for (const el of [panelA, nextCompare ? document.getElementById("panel-b") : null]) {
          if (!el) continue;
          el.classList.remove("is-glitching");
          void (el as HTMLElement).offsetWidth;
          el.classList.add("is-glitching");
          window.setTimeout(() => el.classList.remove("is-glitching"), 260);
        }
      }

      const url = new URL(window.location.href);
      url.searchParams.delete("d");
      url.searchParams.delete("compare");
      if (nextCompare) url.searchParams.set("compare", "1");
      else if (nextDir === "d2") url.searchParams.set("d", "d2");
      if (historyMode === "push") history.pushState({ dir: nextDir, compare: nextCompare }, "", url);
      else if (historyMode === "replace")
        history.replaceState({ dir: nextDir, compare: nextCompare }, "", url);

      setState({ dir: nextDir, compare: nextCompare });
    },
    [],
  );

  useEffect(() => {
    const initial = stateFromUrl();
    apply(initial.dir, initial.compare, "none");
    const onPop = () => {
      const s = stateFromUrl();
      apply(s.dir, s.compare, "none");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [apply]);

  return (
    <fieldset className="controls" aria-label="Visual direction">
      <span className="controls-label">direction</span>
      <a
        href="?d=d1"
        title={DIR_LABEL.d1}
        aria-current={!state.compare && state.dir === "d1" ? "true" : undefined}
        onClick={(event) => {
          event.preventDefault();
          apply("d1", false, "push");
        }}
      >
        D1 Phosphor
      </a>
      <a
        href="?d=d2"
        title={DIR_LABEL.d2}
        aria-current={!state.compare && state.dir === "d2" ? "true" : undefined}
        onClick={(event) => {
          event.preventDefault();
          apply("d2", false, "push");
        }}
      >
        D2 Amber
      </a>
      <span className="controls-sep" aria-hidden="true" />
      <a
        href={state.compare ? `?d=${state.dir}` : "?compare=1"}
        title="Show both directions side by side on wide screens"
        aria-current={state.compare ? "true" : undefined}
        onClick={(event) => {
          event.preventDefault();
          apply(state.dir, !state.compare, "push");
        }}
      >
        Compare
      </a>
    </fieldset>
  );
}
