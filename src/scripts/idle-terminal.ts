// Ambient terminal: a faint prompt types commands inside the active viewport.
// Own timer chain, independent from the idle glitch scheduler; bounded DOM and motion-safe.

const REDUCED = "(prefers-reduced-motion: reduce)";
const PROMPT = "$";
const LINE_CLASS = "idle-term-line";
const TEXT_CLASS = "idle-term-text";
const CURSOR_CLASS = "idle-term-cursor";
const SESSION_LINES = 6;

const COMMANDS = [
  "ls models --abliterated",
  "grep -i glm catalog.json",
  "head -3 hosts/deepseek.json",
  "tail -f prices.log",
  "whois aeglelabs.dev",
  "cat labs/moonshot.meta",
  "find . -name '*.abi'",
  "history | grep qwen",
  "jq '.offers[].input' qwen.json",
  "traceroute api.deepseek.com",
  "ps aux | grep terminal",
  "uptime",
  "df -h /catalog",
  "curl -sI nullpages.aeglelabs.dev",
];

export function terminalLineCap(width: number, height: number): number {
  if (width < 360 || height < 480) return 1;
  if (width < 720 || height < 720) return 2;
  return 3;
}

function start(): void {
  const found = document.querySelector<HTMLElement>("main.dir-scope");
  if (!found) return;
  const scope = found;

  const media = window.matchMedia(REDUCED);
  const term = document.createElement("div");
  term.className = "idle-term";
  term.setAttribute("aria-hidden", "true");
  term.hidden = true;
  scope.append(term);

  let timer: number | undefined;
  let lines: HTMLElement[] = [];
  let current: HTMLElement | null = null;
  let currentText: HTMLElement | null = null;
  let currentCursor: HTMLElement | null = null;
  let command = "";
  let typed = 0;
  let sessionLines = 0;
  let lastCommand = -1;

  function viewport(): { width: number; height: number } {
    const vv = window.visualViewport;
    return {
      width: vv?.width ?? (window.innerWidth || document.documentElement.clientWidth),
      height: vv?.height ?? (window.innerHeight || document.documentElement.clientHeight),
    };
  }

  function trim(): void {
    const { width, height } = viewport();
    const cap = terminalLineCap(width, height);
    while (lines.length > cap) {
      const old = lines.shift();
      old?.remove();
    }
  }

  function clearLines(): void {
    for (const line of lines) line.remove();
    lines = [];
    current = null;
    currentText = null;
    currentCursor = null;
  }

  function pause(): void {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  }

  function schedule(delay: number): void {
    if (timer !== undefined) window.clearTimeout(timer);
    if (media.matches || document.hidden || term.hidden) {
      timer = undefined;
      return;
    }
    timer = window.setTimeout(step, delay);
  }

  function beginCommand(): void {
    if (media.matches || document.hidden || term.hidden) return;
    if (sessionLines >= SESSION_LINES) {
      clearLines();
      sessionLines = 0;
      schedule(2600 + Math.random() * 3200);
      return;
    }
    let index = Math.floor(Math.random() * COMMANDS.length);
    if (COMMANDS.length > 1 && index === lastCommand) index = (index + 1) % COMMANDS.length;
    lastCommand = index;
    command = COMMANDS[index] ?? "";
    sessionLines++;

    const line = document.createElement("div");
    line.className = LINE_CLASS;
    const prompt = document.createElement("span");
    prompt.className = "idle-term-prompt";
    prompt.textContent = PROMPT;
    const text = document.createElement("span");
    text.className = TEXT_CLASS;
    const cursor = document.createElement("span");
    cursor.className = CURSOR_CLASS;
    line.append(prompt, text, cursor);
    term.append(line);
    lines.push(line);
    trim();

    current = line;
    currentText = text;
    currentCursor = cursor;
    typed = 0;
    schedule(220 + Math.random() * 420);
  }

  function finishCommand(): void {
    currentCursor?.remove();
    current = null;
    currentText = null;
    currentCursor = null;
    schedule(1000 + Math.random() * 1400);
  }

  function step(): void {
    timer = undefined;
    if (media.matches || document.hidden || term.hidden) return;
    if (!current || !currentText) {
      beginCommand();
      return;
    }
    typed++;
    currentText.textContent = command.slice(0, typed);
    if (typed >= command.length) {
      finishCommand();
      return;
    }
    const base = 34 + Math.random() * 42;
    schedule(Math.random() < 0.08 ? base + 120 + Math.random() * 180 : base);
  }

  function activate(delay = 900 + Math.random() * 1200): void {
    term.hidden = false;
    schedule(delay);
  }

  function stop(): void {
    pause();
    clearLines();
    sessionLines = 0;
    term.hidden = true;
  }

  media.addEventListener("change", () => {
    if (media.matches) stop();
    else activate();
  });
  window.addEventListener("pagehide", () => {
    pause();
    clearLines();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !media.matches && !document.hidden && term.hidden) activate();
    else if (event.persisted && !media.matches && timer === undefined) schedule(600 + Math.random() * 600);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
    } else if (!media.matches && timer === undefined) {
      if (term.hidden) activate(600 + Math.random() * 600);
      else schedule(600 + Math.random() * 600);
    }
  });
  window.addEventListener("resize", () => {
    if (!term.hidden) trim();
  });

  if (!media.matches) activate();
}

if (typeof document !== "undefined") start();
