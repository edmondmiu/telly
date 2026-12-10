import { locate, videoUrl } from "./schedule.js";
import { cards } from "./ui.js";
import { IDENT_GAP, STALL_SECONDS, MAX_FAILURES, RETRY_SECONDS, MIN_REMAINING } from "./config.js";

/**
 * Drives the single <video> element from the schedule.
 * The schedule is the authority: whatever the video does, we resync to the clock.
 */
export function createPlayer({ video, card, tap, epochMs, onNow }) {
  let channel = null;
  let token = 0;          // bumps on every tune/resync so stale timers do nothing
  let timers = [];
  let failures = 0;
  let wantSound = true;

  const later = (fn, ms) => { const id = setTimeout(fn, Math.max(0, ms)); timers.push(id); return id; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  function showCard(html) {
    card.innerHTML = html;
    card.hidden = false;
    video.style.visibility = "hidden";
  }
  function hideCard() { card.hidden = true; card.innerHTML = ""; video.style.visibility = "visible"; }
  function stopVideo() {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  async function tryPlay() {
    const my = token;
    try { await video.play(); tap.hidden = true; }
    catch (e) {
      // AbortError just means we changed src under it; only a real refusal needs a tap.
      if (my === token && e.name === "NotAllowedError") tap.hidden = false;
    }
  }

  function setMuted(m) { wantSound = !m; video.muted = m; }


  /** Tune to a channel. Call from a user gesture the first time. */
  function tune(ch) {
    clearTimers();
    token++;
    channel = ch;
    failures = 0;
    tap.hidden = true;
    stopVideo();
    sync();
  }

  /** Recompute where the channel is right now and show it. */
  function sync() {
    if (!channel || channel.type !== "archive") return;
    clearTimers();
    const my = ++token;
    const items = channel.items;
    const loc = locate(items, IDENT_GAP, epochMs, Date.now());
    const item = items[loc.index];

    if (loc.kind === "ident" || (loc.kind === "item" && loc.remaining < Math.min(MIN_REMAINING, item.duration / 2))) {
      // Between items, or too little left to bother: ident card for the next item.
      const next = loc.kind === "ident" ? item : items[(loc.index + 1) % items.length];
      stopVideo();
      tap.hidden = true;
      showCard(cards.ident(channel, next));
      onNow({ item: next, upcoming: true });
      later(() => my === token && sync(), loc.untilNext * 1000);
      return;
    }
    playItem(item, loc, my);
  }

  function playItem(item, loc, my) {
    const slotEnd = Date.now() + loc.remaining * 1000;
    hideCard();
    onNow({ item });
    video.muted = !wantSound;
    video.src = videoUrl(item);
    let lastTime = -1, lastProgress = Date.now(), started = false;

    video.onloadedmetadata = () => {
      if (my !== token) return;
      try { video.currentTime = Math.min(loc.offset, Math.max(0, (video.duration || item.duration) - 1)); } catch { /* seek later */ }
    };
    video.onplaying = () => { if (my === token) tap.hidden = true; };
    video.onerror = () => my === token && fail(item, slotEnd, my);
    video.onended = () => my === token && sync();
    tryPlay();

    // Watchdog: progress check every second; a stall of STALL_SECONDS is a failure.
    const watch = setInterval(() => {
      if (my !== token) return clearInterval(watch);
      if (!tap.hidden) { lastProgress = Date.now(); return; } // waiting on the viewer, not broken
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime; lastProgress = Date.now();
        if (!started && video.currentTime > 0) { started = true; failures = 0; }
      } else if (Date.now() - lastProgress > STALL_SECONDS * 1000) {
        clearInterval(watch);
        fail(item, slotEnd, my);
      }
    }, 1000);
    timers.push(watch);
    // Slot end is the authority even if the file runs long.
    later(() => my === token && sync(), loc.remaining * 1000);
  }

  function fail(item, slotEnd, my) {
    if (my !== token) return;
    clearTimers();
    ++token;
    const mine = token;
    failures++;
    stopVideo();
    tap.hidden = true;
    if (failures >= MAX_FAILURES) {
      showCard(cards.test());
      onNow({ trouble: true });
      later(() => { if (mine === token) { failures = MAX_FAILURES - 1; sync(); } }, RETRY_SECONDS * 1000);
    } else {
      showCard(cards.filler());
      onNow({ item, trouble: true });
      // Retry within 15 s rather than holding the card for the whole slot.
      later(() => mine === token && sync(), Math.max(1000, Math.min(slotEnd - Date.now(), 15000)));
    }
  }

  function resume() { if (channel?.type === "archive" && !tap.hidden) tryPlay(); }
  function stop() { clearTimers(); token++; channel = null; stopVideo(); card.hidden = true; }

  tap.addEventListener("click", resume);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });

  return { tune, sync, stop, setMuted, get channel() { return channel; } };
}
