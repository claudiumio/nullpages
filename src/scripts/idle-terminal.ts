// Idle terminal easter egg: a faint command types itself between the brand and appearance controls.
// One timeout chain keeps it bounded and pauses when the tab is hidden or motion is reduced.

const REDUCED = "(prefers-reduced-motion: reduce)";
const PROMPT = "$";
const LINE_CLASS = "idle-term-line";
const TEXT_CLASS = "idle-term-text";
const CURSOR_CLASS = "idle-term-cursor";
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

export function nextCommandIndex(length: number, last = -1, random: () => number = Math.random): number {
  if (length <= 0) return -1;
  if (length === 1) return 0;
  if (last < 0) return Math.floor(random() * length);
  return (last + 1 + Math.floor(random() * (length - 1))) % length;
}

function start(): void {
  const found = document.querySelector<HTMLElement>(".topbar-term");
  if (!found) return;
  const term = found;
  const media = window.matchMedia(REDUCED);

  const line = document.createElement("span");
  line.className = LINE_CLASS;
  line.setAttribute("aria-hidden", "true");
  const prompt = document.createElement("span");
  prompt.className = "idle-term-prompt";
  prompt.textContent = PROMPT;
  const text = document.createElement("span");
  text.className = TEXT_CLASS;
  const cursor = document.createElement("span");
  cursor.className = CURSOR_CLASS;
  line.append(prompt, text, cursor);
  term.append(line);

  let timer: number | undefined;
  let command = "";
  let typed = 0;
  let typing = false;
  let lastCommand = -1;

  function pause(): void {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  }

  function schedule(delay: number): void {
    pause();
    if (media.matches || document.hidden || term.hidden) return;
    timer = window.setTimeout(tick, delay);
  }

  function begin(): void {
    lastCommand = nextCommandIndex(COMMANDS.length, lastCommand);
    command = COMMANDS[lastCommand] ?? COMMANDS[0];
    typed = 0;
    typing = true;
    text.textContent = "";
    if (!cursor.isConnected) line.append(cursor);
    schedule(200 + Math.random() * 320);
  }

  function finish(): void {
    typing = false;
    cursor.remove();
    schedule(1000 + Math.random() * 1400);
  }

  function tick(): void {
    timer = undefined;
    if (media.matches || document.hidden || term.hidden) return;
    if (!typing) {
      begin();
      return;
    }
    typed += 1;
    text.textContent = command.slice(0, typed);
    if (typed >= command.length) {
      finish();
      return;
    }
    const jitter = Math.random() < 0.08 ? 120 + Math.random() * 180 : 0;
    schedule(34 + Math.random() * 42 + jitter);
  }

  function activate(delay = 900 + Math.random() * 1200): void {
    term.hidden = false;
    schedule(delay);
  }

  function stop(): void {
    pause();
    typing = false;
    command = "";
    typed = 0;
    text.textContent = "";
    cursor.remove();
    lastCommand = -1;
    term.hidden = true;
  }

  media.addEventListener("change", () => {
    if (media.matches) stop();
    else activate();
  });
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !media.matches && timer === undefined) {
      if (term.hidden) activate(600 + Math.random() * 600);
      else schedule(600 + Math.random() * 600);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
    } else if (!media.matches && timer === undefined) {
      if (term.hidden) activate(600 + Math.random() * 600);
      else schedule(600 + Math.random() * 600);
    }
  });

  if (!media.matches) activate();
}

if (typeof document !== "undefined") start();
