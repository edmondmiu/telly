import { videoUrl } from "./schedule.js";
import { skipTo, fmtCounter } from "./tapes.js";
import { cards } from "./ui.js";
import { enableSubs, clearSubs } from "./subs.js";

const LABEL = { play: "PLAY ▶", pause: "PAUSE ❚❚", wait: "PLAY ▶ …", stop: "STOP ■" };

/**
 * AV mode: one tape on the one <video>, plain controls, blue VCR display.
 * Separate from the live player: main calls player.stop() before start().
 */
export function createAV({ video, card, tap, screen, vcr, vcrState, vcrCount, onNow }) {
  let tape = null, base = "wait", flash = "", flashTimer = 0;

  const paint = () => { vcrState.textContent = flash || LABEL[base]; };
  const count = () => { vcrCount.textContent = fmtCounter(video.currentTime); };
  function setBase(b) { if (tape) { base = b; paint(); } }
  function say(text) { flash = text; paint(); clearTimeout(flashTimer); flashTimer = setTimeout(() => { flash = ""; paint(); }, 900); }
  function showStop(msg) { card.innerHTML = cards.stop(msg); card.hidden = false; video.style.visibility = "hidden"; }
  function hideCard() { card.hidden = true; card.innerHTML = ""; video.style.visibility = "visible"; }

  async function tryPlay() {
    try { await video.play(); tap.hidden = true; }
    catch (e) { if (tape && e.name === "NotAllowedError") tap.hidden = false; }
  }

  video.addEventListener("loadedmetadata", () => { if (tape) enableSubs(video, tape); });
  video.addEventListener("playing", () => { if (tape) { setBase("play"); tap.hidden = true; } });
  video.addEventListener("play", () => setBase("play"));
  video.addEventListener("pause", () => { if (tape && !video.ended) setBase("pause"); });
  video.addEventListener("waiting", () => setBase("wait"));
  video.addEventListener("timeupdate", () => tape && count());
  video.addEventListener("ended", () => { if (!tape) return; setBase("stop"); count(); showStop("⏏ to choose another tape"); });
  video.addEventListener("error", () => { if (!tape) return; setBase("stop"); showStop("Tape unreadable. ⏏ to choose another"); });
  tap.addEventListener("click", () => { if (tape) tryPlay(); });

  function start(t, muted) {
    tape = t;
    clearTimeout(flashTimer); flash = "";
    video.onloadedmetadata = video.onerror = video.onended = video.onplaying = null; // live player's leftovers
    hideCard();
    screen.classList.add("av");
    document.body.classList.add("is-av");
    vcr.hidden = false;
    setBase("wait");
    video.muted = muted;
    clearSubs(video);
    video.dataset.fit = t.fit || "";
    video.src = videoUrl(t);
    video.currentTime = 0;
    count();
    tryPlay();
    history.replaceState(null, "", `?tape=${encodeURIComponent(t.uid || t.id)}`);
    onNow({ tape: t });
  }

  /** Leave AV mode and clear the tape. Safe to call when not in AV. */
  function exit() {
    if (!tape) return;
    tape = null;
    clearTimeout(flashTimer);
    video.pause();
    video.removeAttribute("src");
    video.load();
    hideCard();
    tap.hidden = true;
    vcr.hidden = true;
    screen.classList.remove("av");
    document.body.classList.remove("is-av");
    history.replaceState(null, "", location.pathname);
  }

  function toggle() {
    if (!tape) return;
    if (video.ended) { hideCard(); video.currentTime = 0; tryPlay(); return; }
    if (video.paused) tryPlay(); else video.pause();
  }
  function skip(dir) {
    if (!tape) return;
    const dur = video.duration || tape.duration;
    if (video.ended) hideCard();
    video.currentTime = skipTo(video.currentTime, dur, dir);
    say(dir < 0 ? "◀◀" : "▶▶");
    count();
    if (video.ended || base === "stop") tryPlay();
  }

  return { start, exit, toggle, skip, get active() { return !!tape; }, get tape() { return tape; } };
}
