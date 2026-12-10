import { SETTINGS } from "./settings.js";
import { locate, guideRowsAt, isRated, hasAdvisory, displayTitle, skipsItem, substitutePlan } from "./day.js";
import { fmtLength, tapeId } from "./tapes.js";
import { TAKEDOWN_EMAIL, SOURCE_URL } from "./config.js";

const TZ = "Europe/London";
const hm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const colours = ["c-yellow", "c-cyan", "c-green", "c-magenta"];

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

/**
 * One teletext overlay with pages:
 * P100 index, P101-P112 a guide page per channel (today's times), P150 ON TAPE, P190 Settings, P199 About.
 * Navigation is by tapping rows and the prev/next buttons. No number entry.
 */
export function createTeletext({ settings, el, channels, shelf, schedule, getChannelIndex, onTune, onTape }) {
  const pages = [100, ...channels.map((c) => 100 + c.number), 150, 190, 199];
  let page = 100, tab = 0, timer = 0, clockTimer = 0;
  const chanOf = (p) => channels.findIndex((c) => 100 + c.number === p);
  const sourceLink = /^https?:/.test(SOURCE_URL) ? `<p class="small"><a href="${esc(SOURCE_URL)}" target="_blank" rel="noopener">Source code</a></p>` : "";

  el.innerHTML = `
    <div class="tt" role="dialog" aria-modal="true" aria-label="Teletext">
      <div class="tt-head"><span id="tt-title"></span><span id="tt-clock"></span></div>
      <div class="tt-list" id="tt-list"></div>
      <div class="tt-foot">
        <button class="tt-nav" id="tt-prev"></button>
        <button class="tt-close" id="tt-close">CLOSE (Esc)</button>
        <button class="tt-nav" id="tt-next"></button>
      </div>
    </div>`;
  const $ = (id) => el.querySelector("#" + id);
  const list = $("tt-list"), clock = $("tt-clock"), title = $("tt-title");

  const rowHead = (num, name, i) => `<span class="tt-num">${num}</span><span class="tt-name ${colours[i % colours.length]}">${esc(name)}</span>`;

  const tag = (r) => (r ? ` [${r}]` : "");
  function indexPage(now) {
    const rows = channels.map((ch, i) => {
      const { slot } = locate(schedule, ch, now);
      let line;
      const mode = settings.get("advisory");
      const shown = (s) => (s.kind === "item" && skipsItem(mode, s.item) ? (substitutePlan(schedule, ch, mode, s).find((x) => x.item) || {}).item : s.item);
      if (slot.kind === "item" && !slot.filler && skipsItem(mode, slot.item)) { const sub = shown(slot); line = sub ? displayTitle(sub) + tag(sub.advisory && sub.advisory.rating) : "Family viewing alternative"; }
      else if (slot.kind === "item" && !slot.filler) line = displayTitle(slot.item) + tag(slot.item.advisory && slot.item.advisory.rating);
      else if (slot.kind === "ad") line = "Advertisements";
      else if ((slot.kind === "ident" || slot.kind === "announcer") && skipsItem(mode, slot.next)) line = "Family viewing alternative";
      else if (slot.kind === "ident" || slot.kind === "announcer") line = displayTitle(slot.next) + tag(slot.next.advisory && slot.next.advisory.rating);
      else if (slot.kind === "closedown") line = "Closedown";
      else if (slot.kind === "offair") line = "Off air";
      else line = "Interlude";
      return `<button class="tt-row" data-go="${100 + ch.number}">${rowHead(100 + ch.number, ch.name, i)}<span class="tt-line c-dim">${esc(line)}</span></button>`;
    }).join("");
    return rows
      + `<button class="tt-row" data-go="150">${rowHead(150, "ON TAPE", 0)}<span class="tt-line c-dim">Pick a tape and play it from the start</span></button>`
      + `<button class="tt-row" data-go="190">${rowHead(190, "SETTINGS", 2)}<span class="tt-line c-dim">Screen filter, channel static, programme advisory</span></button>`
      + `<button class="tt-row" data-go="199">${rowHead(199, "ABOUT", 1)}<span class="tt-line c-dim">About, ratings, takedown</span></button>`;
  }

  function channelPage(i, now) {
    const ch = channels[i];
    const rows = guideRowsAt(schedule, ch, now, 6, settings.get("advisory")).map((r) => {
      const t = esc(r.title) + (r.rating ? ` <b class="tt-rate r${esc(r.rating)}">[${esc(r.rating)}]</b>` : "");
      return r.now
        ? `<span class="tt-line c-white"><b class="tt-time">${timeText(r.start)}</b> <span class="tt-bar c-green">${bar(r.progress)}</span> <span class="tt-title">${t}</span></span>`
        : `<span class="tt-line c-dim"><b class="tt-time">${timeText(r.start)}</b> <span class="tt-title">${t}</span></span>`;
    }).join("");
    return `<button class="tt-row" data-tune="${i}">${rowHead(100 + ch.number, ch.name, i)}<span class="tt-line c-white">&#9654; Watch channel ${ch.number}</span></button>
      <div class="tt-block">${rows}</div>`;
  }

  function tapePage() {
    const tabs = shelf.map((g, k) => `<button class="tt-tab${k === tab ? " on" : ""}" data-tab="${k}">${esc(g.label)}</button>`).join("");
    const rows = shelf[tab].tapes.filter((t) => !skipsItem(settings.get("advisory"), t)).map((t) => `<button class="tt-row tape" data-tape="${esc(tapeId(t))}"><span class="tt-line c-white tt-title">${esc(t.title)}${hasAdvisory(t) ? ` <b class="tt-rate r${esc(t.advisory.rating)}">[${esc(t.advisory.rating)}]</b>` : ""}</span><span class="tt-line c-dim"><b class="tt-time">${t.year || ""}</b> ${fmtLength(t.duration)}</span></button>`).join("");
    return `<div class="tt-tabs" role="tablist">${tabs}</div>${rows}`;
  }

  function settingsPage() {
    return SETTINGS.map((o, i) => {
      if (o.options) {
        const cur = o.options.find((x) => x.value === settings.get(o.key)) || o.options[0];
        return `<button class="tt-row setting" data-cycle="${o.key}">${rowHead("", o.label, i + 2)}<span class="tt-line c-white">${esc(cur.name)}</span><span class="tt-line c-dim">${esc(cur.text)}. Tap to change.</span></button>`;
      }
      const on = settings.get(o.key);
      return `<button class="tt-row setting" data-set="${o.key}" aria-pressed="${on}">${rowHead(on ? "ON" : "OFF", o.label, i + 2)}<span class="tt-line c-dim">${esc(on ? o.on : o.off)}. Tap to turn ${on ? "off" : "on"}.</span></button>`;
    }).join("") + `<div class="tt-text"><p class="small">Saved on this device only.</p></div>`;
  }

  function aboutPage() {
    return `<div class="tt-text">
      <p>A retro telly. Twelve channels follow a daily schedule, so everyone who tunes in sees the same thing at the same moment. The day runs from 06:00 to 06:00 UK time. Two channels close down overnight, and the smaller channels go off air outside their broadcast hours (the guide shows when they return). Everything plays from the Internet Archive.</p>
      <p>Programmes marked PG, 15 or 18 are advisory ratings, set by us from the programme's content, each announced first. 15 and 18 are only scheduled between 21:00 and 05:30 (the watershed); PG can air at any time. On tape you can watch them at any time: you chose to press play.</p>
      <p>In Settings, Programme advisory can skip 15 and 18, or PG as well (Family viewing). On this device only, a skipped programme is replaced by the next suitable episode or by shorter items, and tapes that would be skipped are hidden. Everyone else still sees the shared schedule.</p>
      <p>The films remain their owners' copyright. Nothing is hosted here.</p>
      <p>This is not affiliated with the Internet Archive, the BBC, ITV or any broadcaster. No cookies. Visits are counted anonymously with Cloudflare Web Analytics. The only adverts are vintage ones from the archive.</p>
      <h3>Takedown</h3>
      <p>Rights holder? Email <a class="mail" href="mailto:${esc(TAKEDOWN_EMAIL)}">${esc(TAKEDOWN_EMAIL)}</a> and the title comes off the schedule. To remove a film from the Archive itself, see <a href="https://help.archive.org" target="_blank" rel="noopener">https://help.archive.org</a>.</p>
      ${sourceLink}</div>`;
  }

  const titles = { 100: "TELLY TEXT", 150: "ON TAPE", 190: "SETTINGS", 199: "ABOUT" };
  function render(keepScroll) {
    const now = Date.now();
    const top = list.scrollTop;
    let body;
    if (page === 100) body = indexPage(now);
    else if (page === 150) body = tapePage();
    else if (page === 190) body = settingsPage();
    else if (page === 199) body = aboutPage();
    else body = channelPage(chanOf(page), now);
    list.innerHTML = body;
    list.scrollTop = keepScroll ? top : 0;
    const on = list.querySelector(".tt-tab.on");
    if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" });
    title.textContent = `P${page} ${titles[page] || "TELLY GUIDE"}`;
    const k = pages.indexOf(page);
    $("tt-prev").innerHTML = `&#9664; P${pages[(k - 1 + pages.length) % pages.length]}`;
    $("tt-next").innerHTML = `P${pages[(k + 1) % pages.length]} &#9654;`;
  }
  const tick = () => { clock.textContent = clockText(Date.now()); };

  function open(p = 100) {
    page = pages.includes(p) ? p : 100;
    render(false); tick();
    el.hidden = false;
    clearInterval(timer); clearInterval(clockTimer);
    timer = setInterval(() => (page !== 150 ? render(true) : null), 30000);
    clockTimer = setInterval(tick, 1000);
    $("tt-close").focus({ preventScroll: true });
  }
  function close() { el.hidden = true; clearInterval(timer); clearInterval(clockTimer); }
  const isOpen = () => !el.hidden;
  const step = (d) => { const k = pages.indexOf(page); page = pages[(k + d + pages.length) % pages.length]; render(false); };
  /** The guide page for the channel now on (or P101). */
  const guidePage = () => 100 + channels[Math.max(0, getChannelIndex())].number;
  const toggleAt = (p) => (isOpen() && page === p ? close() : open(p));

  list.addEventListener("click", (e) => {
    const t = e.target.closest("[data-go],[data-tune],[data-tape],[data-tab],[data-set],[data-cycle]");
    if (!t) return;
    if (t.dataset.go) { page = Number(t.dataset.go); render(false); }
    else if (t.dataset.cycle) { settings.cycle(t.dataset.cycle); render(true); }
    else if (t.dataset.set) { settings.toggle(t.dataset.set); render(true); }
    else if (t.dataset.tab) { tab = Number(t.dataset.tab); render(false); }
    else if (t.dataset.tune) { close(); onTune(Number(t.dataset.tune)); }
    else if (t.dataset.tape) { close(); onTape(t.dataset.tape); }
  });
  $("tt-close").onclick = close;
  $("tt-prev").onclick = () => step(-1);
  $("tt-next").onclick = () => step(1);
  el.addEventListener("click", (e) => { if (e.target === el) close(); });

  return { open, close, isOpen, step, guidePage, toggleAt, toggleText: () => toggleAt(100), toggleGuide: () => toggleAt(guidePage()), openTapes: () => open(150), openAbout: () => open(199), openSettings: () => open(190) };
}
