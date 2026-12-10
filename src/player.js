import { videoUrl } from "./schedule.js";
import { locate } from "./day.js";
import { cards } from "./ui.js";
import { START_SECONDS, STALL_SECONDS, MAX_FAILURES, RETRY_SECONDS, MIN_REMAINING } from "./config.js";

/**
 * Drives the single <video> element from the daypart schedule (src/day.js).
 * The schedule is the authority: whatever the video does, we resync to the clock.
 * `schedule` is the object from prepare(); onBadge(rating|null) and onTone(bool) are optional.
 */
export function createPlayer({ video, card, tap, schedule, onNow, onBadge = () => {}, onTone = () => {} }) {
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

  /** A card slot: show it, say what is on, and come back when the slot ends. */
  function cardSlot(html, loc, my, now, extra = {}) {
    stopVideo();
    tap.hidden = true;
    showCard(html);
    onNow(now);
    if (extra.badge) onBadge(extra.badge);
    if (extra.tone) onTone(true);
    later(() => my === token && sync(), loc.remaining * 1000 + 30);
  }

  /** Recompute where the channel is right now and show it. */
  function sync() {
    if (!channel || channel.type !== "archive") return;
    clearTimers();
    const my = ++token;
    onBadge(null);
    onTone(false);
    const loc = locate(schedule, channel, Date.now());
    const slot = loc.slot;

    if (slot.kind === "ident") return cardSlot(cards.ident(channel, slot.next), loc, my, { item: slot.next, upcoming: true });
    if (slot.kind === "announcer") return cardSlot(cards.announcer(slot.text, slot.rating), loc, my, { item: slot.next, upcoming: true });
    if (slot.kind === "closedown") return cardSlot(cards.closedown(channel, slot.resume), loc, my, { text: `Closedown. Programmes resume at ${slot.resume}` }, { tone: true });
    if (slot.kind === "card") return cardSlot(cards.continue(), loc, my, { text: "Programmes will continue shortly" });
    const item = slot.item;
    if (loc.remaining < Math.min(MIN_REMAINING, item.duration / 2)) {
      // Too little left to bother: hold a card until the slot ends.
      return cardSlot(cards.continue(), loc, my, { text: "Programmes will continue shortly" });
    }
    playItem(item, loc, my);
  }

  function playItem(item, loc, my) {
    const slotEnd = Date.now() + loc.remaining * 1000;
    hideCard();
    onNow({ item });
    onBadge(item.advisory?.rating || null); // badge stays up for the whole programme
    video.muted = !wantSound;
    video.src = videoUrl(item);
    let lastTime = -1, lastProgress = Date.now(), started = false, ended = false;

    video.onloadedmetadata = () => {
      if (my !== token) return;
      try { video.currentTime = Math.min(loc.offset, Math.max(0, (video.duration || item.duration) - 1)); } catch { /* seek later */ }
    };
    video.onplaying = () => { if (my === token) tap.hidden = true; };
    video.onerror = () => my === token && fail(item, slotEnd, my);
    // A file that ends before its slot does: hold a card rather than replay it.
    video.onended = () => {
      if (my !== token) return;
      ended = true; // stop the stall watchdog: a short file is not a failure
      const left = slotEnd - Date.now();
      if (left < 1500) return sync();
      stopVideo();
      showCard(cards.continue());
      onNow({ text: "Programmes will continue shortly" });
    };
    tryPlay();

    // Watchdog: progress check every second; a stall of STALL_SECONDS is a failure.
    const watch = setInterval(() => {
      if (my !== token || ended) return clearInterval(watch);
      if (!tap.hidden) { lastProgress = Date.now(); return; } // waiting on the viewer, not broken
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime; lastProgress = Date.now();
        if (!started && !video.paused && !video.seeking && video.readyState >= 3) { started = true; failures = 0; } // real playback, not just the seek
      } else if (Date.now() - lastProgress > (started ? STALL_SECONDS : START_SECONDS) * 1000) {
        clearInterval(watch);
        fail(item, slotEnd, my);
      }
    }, 1000);
    timers.push(watch);
    // Slot end is the authority even if the file runs long.
    later(() => my === token && sync(), loc.remaining * 1000 + 30);
  }

  function fail(item, slotEnd, my) {
    if (my !== token) return;
    clearTimers();
    ++token;
    const mine = token;
    failures++;
    stopVideo();
    tap.hidden = true;
    onBadge(null);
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
  function stop() { clearTimers(); token++; channel = null; stopVideo(); card.hidden = true; onBadge(null); onTone(false); }

  tap.addEventListener("click", resume);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });

  return { tune, sync, stop, setMuted, get channel() { return channel; } };
}
