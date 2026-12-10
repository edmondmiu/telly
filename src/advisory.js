// Programme advisory setting: pure functions for skipping rated items and choosing what plays instead.
// Modes: "all" (default, the shared schedule as is), "skip" (15 and 18), "family" (PG, 15 and 18).
import { hash, shuffled, hasAdvisory, poolItems } from "./day.js";

export const ADVISORY_MODES = ["all", "skip", "family"];
export const SHORT_SECONDS = 900; // substitutes prefer items up to 15 minutes: cartoons, PIFs, shorts

/** Does this device skip `item` under `mode`? */
export function skipsItem(mode, item) {
  const r = item && item.advisory && item.advisory.rating;
  if (!r || mode === "all" || !mode) return false;
  return mode === "family" ? r === "PG" || r === "15" || r === "18" : r === "15" || r === "18";
}

/** First allowed episode after `item` in its series (season/episode order, wrapping), or null. */
export function nextAllowedEpisode(ctx, mode, item) {
  const list = item.series && ctx.series && ctx.series.get(item.series);
  if (!list) return null;
  const i = list.findIndex((e) => e.uid === item.uid);
  if (i < 0) return null;
  for (let k = 1; k < list.length; k++) {
    const e = list[(i + k) % list.length];
    if (!skipsItem(mode, e)) return e;
  }
  return null;
}

/**
 * What this device plays in place of a skipped item slot. Returns contiguous segments covering the slot:
 *   { start, end, item?, cut? }   no item = the "Programmes will continue shortly" card.
 * An episode is replaced by the next allowed episode of its series (cut at the slot end if longer, a card for the
 * rest if shorter). Otherwise, or when the series has none, unrated short items from the channel's pools are chained,
 * chosen deterministically from the channel and slot start.
 */
export function substitutePlan(ctx, channel, mode, slot) {
  const key = `${channel.number}|${slot.start}|${mode}`;
  ctx.subCache = ctx.subCache || new Map();
  if (ctx.subCache.has(key)) return ctx.subCache.get(key);
  const total = slot.end - slot.start;
  const segs = [];
  let t = slot.start;
  const ep = nextAllowedEpisode(ctx, mode, slot.item);
  if (ep) {
    const end = Math.min(slot.end, t + ep.duration * 1000);
    segs.push({ start: t, end, item: ep, cut: t + ep.duration * 1000 > slot.end });
    t = end;
  } else {
    const names = [...new Set((channel.dayparts || []).flatMap((d) => d.pools || []))];
    const cands = shuffled(poolItems(ctx, names).filter((it) => it.kind !== "ad" && !hasAdvisory(it) && it.duration >= 1 && it.uid !== slot.item.uid), hash(`${channel.number}|${slot.start}|sub`));
    const ordered = [...cands.filter((c) => c.duration <= SHORT_SECONDS), ...cands.filter((c) => c.duration > SHORT_SECONDS)];
    const used = new Set();
    for (let guard = 0; guard < 500; guard++) {
      const left = slot.end - t;
      const pick = ordered.find((c) => !used.has(c.uid) && c.duration * 1000 <= left);
      if (!pick) {
        // Nothing fits the rest: more than a minute left takes the next candidate and cuts it at the slot end.
        const more = left > 60e3 ? ordered.find((c) => !used.has(c.uid)) : null;
        if (more) segs.push({ start: t, end: slot.end, item: more, cut: true }), t = slot.end;
        break;
      }
      used.add(pick.uid);
      segs.push({ start: t, end: t + pick.duration * 1000, item: pick });
      t += pick.duration * 1000;
    }
  }
  if (t < slot.end) segs.push({ start: t, end: slot.end });
  if (!segs.length || total <= 0) segs.push({ start: slot.start, end: slot.end });
  ctx.subCache.set(key, segs);
  return segs;
}

/** The segment of a plan holding instant `ms`. */
export const segmentAt = (plan, ms) => plan.find((s) => ms >= s.start && ms < s.end) || plan[plan.length - 1];
