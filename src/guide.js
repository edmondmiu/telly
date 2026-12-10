import { guideAt } from "./schedule.js";
import { IDENT_GAP } from "./config.js";

const TZ = "Europe/London";
const hm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** "Wed 10 Dec 14:32:05" in UK time. */
export function clockText(ms) {
  const p = Object.fromEntries(clockFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month} ${p.hour}:${p.minute}:${p.second}`;
}
export const timeText = (ms) => hm.format(new Date(ms));

/** Block progress bar, e.g. "████░░░░░░". */
export function bar(progress, cells = 10) {
  const n = Math.max(0, Math.min(cells, Math.round(progress * cells)));
  return "█".repeat(n) + "░".repeat(cells - n);
}

/** Teletext-style listings page. Works with the TV on or off. */
export function createGuide({ el, channels, epochMs, onPick }) {
  let timer = 0, clockTimer = 0;
  const colours = ["c-yellow", "c-cyan", "c-green", "c-magenta"];

  el.innerHTML = `
    <div class="tt" role="dialog" aria-modal="true" aria-label="TV guide">
      <div class="tt-head"><span>P100 TELLY GUIDE</span><span id="tt-clock"></span></div>
      <div class="tt-list" id="tt-list"></div>
      <div class="tt-foot"><button class="tt-close" id="tt-close">CLOSE (Esc)</button><span>Times are UK time</span></div>
    </div>`;
  const list = el.querySelector("#tt-list"), clock = el.querySelector("#tt-clock");

  function render() {
    const now = Date.now();
    list.innerHTML = channels.map((ch, i) => {
      const head = `<span class="tt-num">${ch.number}</span><span class="tt-name ${colours[i % colours.length]}">${esc(ch.name)}</span>`;
      const g = guideAt(ch.items, IDENT_GAP, epochMs, now, 8);
      const title = (it) => (it.kind === "ad" ? "Advertisements" : it.title);
      // Consecutive ad breaks collapse into one "Advertisements" row.
      const rows = [];
      if (g.current) rows.push({ now: true, ad: ch.items[g.current.index].kind === "ad", title: title(ch.items[g.current.index]), start: g.current.startMs, progress: g.current.progress });
      for (const n of g.next) {
        const it = ch.items[n.index], ad = it.kind === "ad", last = rows[rows.length - 1];
        if (ad && last && last.ad) continue;
        rows.push({ ad, title: title(it), start: n.startMs });
      }
      const lines = rows.slice(0, g.current ? 4 : 3).map((r) => r.now
        ? `<span class="tt-line c-white"><b class="tt-time">${timeText(r.start)}</b> <span class="tt-bar c-green">${bar(r.progress)}</span> <span class="tt-title">${esc(r.title)}</span></span>`
        : `<span class="tt-line c-dim"><b class="tt-time">${timeText(r.start)}</b> <span class="tt-title">${esc(r.title)}</span></span>`);
      if (!g.current) lines.unshift(`<span class="tt-line c-white">&#9654; changing over</span>`);
      return `<button class="tt-row" data-i="${i}">${head}${lines.join("")}</button>`;
    }).join("");
  }
  const tick = () => { clock.textContent = clockText(Date.now()); };

  function open() {
    render(); tick();
    el.hidden = false;
    clearInterval(timer); clearInterval(clockTimer);
    timer = setInterval(render, 30000);
    clockTimer = setInterval(tick, 1000);
    el.querySelector("#tt-close").focus({ preventScroll: true });
  }
  function close() { el.hidden = true; clearInterval(timer); clearInterval(clockTimer); }
  const isOpen = () => !el.hidden;
  const toggle = () => (isOpen() ? close() : open());

  list.addEventListener("click", (e) => {
    const row = e.target.closest(".tt-row");
    if (row) { close(); onPick(Number(row.dataset.i)); }
  });
  el.querySelector("#tt-close").onclick = close;
  el.addEventListener("click", (e) => { if (e.target === el) close(); });

  return { open, close, toggle, isOpen, render };
}
