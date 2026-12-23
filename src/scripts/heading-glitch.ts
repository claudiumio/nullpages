const TARGETS = ".brand, .page-title, .section-title, .host-name, .model-name .title-base";

export function glitchDelay(random: () => number = Math.random): number {
  return Math.round(2200 + random() * 3000);
}

function start(): void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const headings = [...document.querySelectorAll<HTMLElement>(TARGETS)];

  function tick(): void {
    if (!reduced.matches && !document.hidden) {
      const visible = headings.filter((heading) => {
        const box = heading.getBoundingClientRect();
        return box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
      });
      const heading = visible[Math.floor(Math.random() * visible.length)];
      if (heading) {
        heading.classList.add("is-glitch");
        heading.addEventListener("animationend", () => heading.classList.remove("is-glitch"), { once: true });
      }
    }
    window.setTimeout(tick, glitchDelay());
  }

  window.setTimeout(tick, glitchDelay());
}

if (typeof document !== "undefined") start();
