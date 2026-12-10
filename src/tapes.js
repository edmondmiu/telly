// Pure helpers for the VHS shelf and AV mode. No DOM.

/** Seconds a skip button jumps: 30 s, or a tenth of a short tape. */
export const tapeStep = (duration) => Math.min(30, duration / 10);

/** New playback position after a skip, kept inside the tape. */
export function skipTo(current, duration, dir) {
  return Math.max(0, Math.min(duration, current + dir * tapeStep(duration)));
}

/** VCR counter, H:MM:SS. */
export function fmtCounter(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

/** Tape length for the shelf: m:ss, or h:mm:ss over an hour. */
export function fmtLength(sec) {
  const s = Math.round(sec || 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

/** The tape id in a query string like "?tape=abc", or null. */
export function parseTapeParam(search) {
  const id = new URLSearchParams(search || "").get("tape");
  return id && id.trim() ? id.trim() : null;
}

/** Shelf groups: one per channel (programmes only), then ADVERTS (de-duplicated). `ads` is the top-level ad pool. */
export function buildShelf(channels, ads = []) {
  const groups = channels.filter((c) => c.items).map((c) => ({
    key: String(c.number), label: c.name, tapes: c.items.filter((i) => i.kind !== "ad"),
  }));
  const seen = new Set(), list = [];
  for (const i of [...ads, ...channels.flatMap((c) => c.items || [])]) {
    if (i.kind === "ad" && !seen.has(tapeId(i))) { seen.add(tapeId(i)); list.push(i); }
  }
  groups.push({ key: "ads", label: "ADVERTS", tapes: list });
  return groups;
}

/** The stable id of an item: its uid, else its Archive identifier. */
export const tapeId = (i) => i.uid || i.id;

/** Find a tape by uid (or, for old links, by Archive identifier) across every channel and the ad pool, or null. */
export function findTape(channels, id, ads = []) {
  const all = [...channels.flatMap((c) => c.items || []), ...ads];
  return all.find((i) => i.uid === id) || all.find((i) => i.id === id) || null;
}
