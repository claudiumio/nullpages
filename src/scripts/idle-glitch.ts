// Idle glitch: random short bursts on words, numbers and the background.
// A single timeout chain keeps it bounded; reduced-motion disables it entirely.

const REDUCED = "(prefers-reduced-motion: reduce)";
const WORD_ROOTS = [
  ".page-title",
  ".model-name",
  ".eyebrow",
  ".lead",
  ".tagline",
  ".page-note",
  ".notepad__note",
  ".section-title",
  ".term-title",
  ".term-cmd",
  ".brand",
  ".host-name",
  ".mhead-note",
  ".quote-text",
  ".alias-line",
].join(",");
const NUMBER_SELECTOR = [
  ".notepad__row b",
  ".subs b",
  ".facet__count",
  ".lhead-count b",
  ".mhead-count",
  ".metric-num",
  ".price-num",
  ".price-unit",
  ".readstamp",
  ".m-seal",
  ".model-meta > span",
].join(",");

const WORD_CLASS = "is-idle-word";
const NUM_CLASS = "is-idle-num";
const SWEEP_CLASS = "is-idle-sweep";
const WORD_MS = 210;
const NUM_MS = 220;
const SWEEP_MS = 300;

export function glitchDelay(random: () => number = Math.random): number {
  return Math.round(2200 + random() * 3000);
}

function wrapWords(root: Element): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue?.trim()) return NodeFilter.FILTER_REJECT;
      if (node.parentElement?.closest(".glitch-word, script, style, .visually-hidden")) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  for (const node of nodes) {
    const value = node.nodeValue ?? "";
    if (!value.trim()) continue;
    const fragment = document.createDocumentFragment();
    for (const part of value.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        fragment.append(part);
        continue;
      }
      const word = document.createElement("span");
      word.className = "glitch-word";
      word.textContent = part;
      fragment.append(word);
    }
    node.replaceWith(fragment);
  }
}

function start(): void {
  const found = document.querySelector<HTMLElement>("main.dir-scope");
  if (!found) return;
  const scope = found;

  const media = window.matchMedia(REDUCED);
  for (const root of scope.querySelectorAll(WORD_ROOTS)) wrapWords(root);
  const words = [...scope.querySelectorAll<HTMLElement>(".glitch-word")];
  const numbers = [...scope.querySelectorAll<HTMLElement>(NUMBER_SELECTOR)];
  if (words.length === 0 && numbers.length === 0) return;

  let timer: number | undefined;
  let active: { el: HTMLElement; cls: string } | null = null;
  let lastWord = -1;
  let lastNumber = -1;

  function clearActive(): void {
    active?.el.classList.remove(active.cls);
    active = null;
  }

  function trigger(el: HTMLElement, cls: string, ms: number): void {
    clearActive();
    el.classList.add(cls);
    active = { el, cls };
    window.setTimeout(() => {
      el.classList.remove(cls);
      if (active?.el === el) active = null;
    }, ms);
  }

  function visibleNow<T extends HTMLElement>(list: T[]): T[] {
    const vv = window.visualViewport;
    const left = vv?.offsetLeft ?? 0;
    const top = vv?.offsetTop ?? 0;
    const width = vv?.width ?? (window.innerWidth || document.documentElement.clientWidth);
    const height = vv?.height ?? (window.innerHeight || document.documentElement.clientHeight);
    return list.filter((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > left &&
        rect.left < left + width &&
        rect.bottom > top &&
        rect.top < top + height
      );
    });
  }

  function pick<T>(list: T[], last: number): { item: T; index: number } {
    let index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === last) index = (index + 1) % list.length;
    return { item: list[index], index };
  }

  function schedule(delay?: number): void {
    if (timer !== undefined) window.clearTimeout(timer);
    if (media.matches) {
      timer = undefined;
      return;
    }
    timer = window.setTimeout(tick, delay ?? glitchDelay());
  }

  function tick(): void {
    timer = undefined;
    if (media.matches || document.hidden) {
      clearActive();
      return;
    }
    if (active) {
      schedule();
      return;
    }

    const vwords = visibleNow(words);
    const vnumbers = visibleNow(numbers);
    const roll = Math.random();
    if (roll < 0.22 || (vnumbers.length === 0 && vwords.length === 0)) {
      trigger(scope, SWEEP_CLASS, SWEEP_MS);
    } else if (roll < 0.52 && vnumbers.length > 0) {
      const next = pick(vnumbers, lastNumber);
      lastNumber = next.index;
      trigger(next.item, NUM_CLASS, NUM_MS);
    } else if (vwords.length > 0) {
      const next = pick(vwords, lastWord);
      lastWord = next.index;
      trigger(next.item, WORD_CLASS, WORD_MS);
    } else {
      trigger(scope, SWEEP_CLASS, SWEEP_MS);
    }
    schedule();
  }

  media.addEventListener("change", () => {
    if (media.matches) {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      clearActive();
    } else {
      schedule(900 + Math.random() * 600);
    }
  });
  function pause(): void {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
    clearActive();
  }
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && timer === undefined) schedule(800 + Math.random() * 800);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
    } else if (!media.matches && timer === undefined) {
      schedule(800 + Math.random() * 800);
    }
  });

  schedule(800 + Math.random() * 800);
}

if (typeof document !== "undefined") start();
