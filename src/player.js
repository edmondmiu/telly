import { videoUrl } from "./schedule.js";
import { enableSubs, clearSubs } from "./subs.js";
import { locate, skipsItem, substitutePlan, segmentAt } from "./day.js";
import { cards } from "./ui.js";
import { START_SECONDS, STALL_SECONDS, MAX_FAILURES, RETRY_SECONDS, MIN_REMAINING } from "./config.js";

/**
 * Drives the single <video> element from the daypart schedule (src/day.js).
 * The schedule is the authority: whatever the video does, we resync to the clock.
 * `schedule` is the object from prepare(); onBadge(rating|null) and onTone(bool) are optional.
 */
export function createPlayer({ video, card, tap, schedule, onNow, onBadge = () => {}, onTone = () => {}, getAdvisory = () => "all", onCut = () => {} }) {
  let channel = null;
  let token = 0;          // bumps on every tune/resync so stale timers do nothing
  let timers = [];
  let failures = 0;
  let wantSound = true;
  let playing = null;     // { uid, slotStart } of the scheduled programme in the player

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
    playing = null;
    onBadge(null);
    onTone(false);
    const loc = locate(schedule, channel, Date.now());
    const slot = loc.slot;

    const mode = getAdvisory();
    if (mode !== "all") {
      if (slot.kind === "item" && !slot.filler && skipsItem(mode, slot.item)) return playPlan(slot, mode, my);
      if ((slot.kind === "ident" || slot.kind === "announcer") && skipsItem(mode, slot.next)) { // no announcer for a skipped item; announce what plays instead
        const itemSlot = loc.day.slots.slice(loc.index).find((s) => s.kind === "item" && s.item === slot.next);
        const sub = itemSlot && (substitutePlan(schedule, channel, mode, itemSlot).find((x) => x.item) || {}).item;
        return cardSlot(sub ? cards.ident(channel, sub) : cards.continue(), loc, my, sub ? { item: sub, upcoming: true } : { text: "Programmes will continue shortly" });
      }
    }
    if (slot.kind === "ident") return cardSlot(cards.ident(channel, slot.next), loc, my, { item: slot.next, upcoming: true });
    if (slot.kind === "announcer") return cardSlot(cards.announcer(slot.text, slot.rating), loc, my, { item: slot.next, upcoming: true });
    if (slot.kind === "closedown") return cardSlot(cards.closedown(channel, slot.resume), loc, my, { text: `Closedown. Programmes resume at ${slot.resume}` }, { tone: true });
    if (slot.kind === "offair") return cardSlot(cards.offair(channel, slot.resume), loc, my, { text: `Off air. On air from ${slot.resume}` });
    if (slot.kind === "card") return cardSlot(cards.continue(), loc, my, { text: "Programmes will continue shortly" });
    const item = slot.item;
    if (loc.remaining < Math.min(MIN_REMAINING, item.duration / 2)) {
      // Too little left to bother: hold a card until the slot ends.
      return cardSlot(cards.continue(), loc, my, { text: "Programmes will continue shortly" });
    }
    playItem(item, loc, my);
  }

  /** This device skips the scheduled item: play its substitute plan, then rejoin the shared schedule at the slot end. */
  function playPlan(slot, mode, my) {
    const now = Date.now();
    const seg = segmentAt(substitutePlan(schedule, channel, mode, slot), now);
    const remaining = Math.max(0, (seg.end - now) / 1000);
    if (!seg.item || remaining < Math.min(MIN_REMAINING, seg.item.duration / 2)) {
      return cardSlot(cards.continue(), { remaining }, my, { text: "Programmes will continue shortly" });
    }
    playItem(seg.item, { offset: (now - seg.start) / 1000, remaining }, my, seg.cut);
  }

  function playItem(item, loc, my, cut = false) {
    const slotEnd = Date.now() + loc.remaining * 1000;
    const slotStart = Date.now() - loc.offset * 1000;
    playing = cut ? null : { uid: item.uid, slotStart };
    hideCard();
    onNow({ item });
    onBadge(item.advisory?.rating || null); // badge stays up for the whole programme
    video.muted = !wantSound;
    video.dataset.fit = item.fit || "";
    video.src = videoUrl(item);
    let lastTime = -1, lastProgress = Date.now(), started = false, ended = false;

    video.onloadedmetadata = () => {
      if (my !== token) return;
      enableSubs(video, item);
      // Recompute from the clock now: loading may have taken seconds since the slot was located.
      const offset = Math.max(0, (Date.now() - slotStart) / 1000);
      try { video.currentTime = Math.min(offset, Math.max(0, (video.duration || item.duration) - 1)); } catch { /* seek later */ }
    };
    clearSubs(video);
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
      if (!tap.hidden || document.hidden) { lastProgress = Date.now(); return; } // waiting on the viewer, or tab in the background: not broken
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
    later(() => { if (my !== token) return; if (cut) onCut(); sync(); }, loc.remaining * 1000 + 30);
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
  // Back from another tab: if the same programme is still on, catch up in place; re-tune only when it has changed.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (channel?.type === "archive" && playing && video.getAttribute("src") && !video.error) {
      const s = locate(schedule, channel, Date.now()).slot;
      const mode = getAdvisory();
      if (s.kind === "item" && s.item.uid === playing.uid && !(mode !== "all" && skipsItem(mode, s.item))) {
        const want = (Date.now() - playing.slotStart) / 1000;
        if (Math.abs(video.currentTime - want) > 5) { try { video.currentTime = want; } catch { /* ignore */ } }
        if (video.paused && tap.hidden) tryPlay();
        return;
      }
    }
    sync();
  });

  return { tune, sync, stop, setMuted, get channel() { return channel; } };
}
