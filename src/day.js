// Daypart schedule maths. Pure functions: no DOM, no clock (pass the time in).
//
// A broadcast day runs 06:00 to 06:00 Europe/London. For a channel and a local date the running
// order is built from the channel's dayparts with a seeded shuffle, so every viewer computes
// the same day with no server.
export const TZ = "Europe/London";
export const IDENT_SECONDS = 4;
export const ANNOUNCER_SECONDS = 5;
export const AD_EVERY_SECONDS = 15 * 60;
export const AD_BREAK_MIN = 120;
export const AD_BREAK_MAX = 180;
export const OVERRUN = 0.5; // an item may run past its daypart end by up to this share of its length
export const DAY_START_HOUR = 6;
export const WATERSHED_FROM = 21 * 60; // minutes after midnight, local
export const WATERSHED_TO = 5 * 60 + 30;

const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

/** Local (Europe/London) wall-clock parts for an instant. */
export function localParts(ms) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, s: +p.second };
}

const offsetAt = (ms) => {
  const p = localParts(ms);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(ms / 1000) * 1000;
};

/** The instant at which London's wall clock reads y-m-d h:min (month is 1-12; d may overflow). */
export function zonedToUtc(y, m, d, h, min) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - offsetAt(guess);
  const o2 = offsetAt(t);
  if (guess - o2 !== t) t = guess - o2;
  return t;
}

const pad = (n) => String(n).padStart(2, "0");
const addDays = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const keyOf = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
const partsOfKey = (key) => { const [y, m, d] = key.split("-").map(Number); return { y, m, d }; };

/** Broadcast day key (YYYY-MM-DD of the local date on which it began) for an instant. */
export function dayKeyOf(ms) {
  const p = localParts(ms);
  return keyOf(p.h < DAY_START_HOUR ? addDays(p.y, p.m, p.d, -1) : p);
}
export const prevKey = (key) => { const k = partsOfKey(key); return keyOf(addDays(k.y, k.m, k.d, -1)); };
export const nextKey = (key) => { const k = partsOfKey(key); return keyOf(addDays(k.y, k.m, k.d, 1)); };

/** { start, end, weekday } of a broadcast day. 23 or 25 hours long on the clock-change days. */
export function dayBounds(key) {
  const k = partsOfKey(key), n = addDays(k.y, k.m, k.d, 1);
  return {
    start: zonedToUtc(k.y, k.m, k.d, DAY_START_HOUR, 0),
    end: zonedToUtc(n.y, n.m, n.d, DAY_START_HOUR, 0),
    weekday: new Date(Date.UTC(k.y, k.m - 1, k.d)).getUTCDay(), // 0 = Sunday
  };
}

/** Wall-clock "HH:MM" within the broadcast day of `key` as an instant. An end of 06:00 means the day's end. */
export function clockToMs(key, hhmm, isEnd = false) {
  const [h, min] = hhmm.split(":").map(Number);
  const k = partsOfKey(key);
  const mins = h * 60 + min;
  const nextDay = mins < DAY_START_HOUR * 60 || (isEnd && mins === DAY_START_HOUR * 60);
  const d = nextDay ? addDays(k.y, k.m, k.d, 1) : k;
  return zonedToUtc(d.y, d.m, d.d, h, min);
}

/** Watershed: items rated 15 or 18 may only start between 21:00 and 05:30 local time. */
export function watershedOk(startMs) {
  const p = localParts(startMs), mins = p.h * 60 + p.min;
  return mins >= WATERSHED_FROM || mins < WATERSHED_TO;
}
export const isRated = (item) => !!(item && item.advisory && (item.advisory.rating === "15" || item.advisory.rating === "18"));

/** May `item` start at `startMs`? (Unrated items always may.) */
export const mayStart = (item, startMs) => !isRated(item) || watershedOk(startMs);

/** Does an item starting at `start` fit a daypart ending at `end`, overrunning by at most 50% of its length (a daypart may set a smaller `overrun`)? */
export function fits(durationSec, startMs, endMs, overrun = OVERRUN) {
  const over = startMs + durationSec * 1000 - endMs;
  return over <= overrun * durationSec * 1000;
}

/** "The following programme contains ... Suitable for adults." */
export const announcerText = (item) => `The following programme contains ${item.advisory.reason}. Suitable for adults.`;

// ---- seeded randomness ------------------------------------------------------
export function hash(str) { // FNV-1a, 32 bit
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(arr, seed) {
  const r = rng(seed), a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---- context ----------------------------------------------------------------
/** Index the data once: uid -> item, plus a cache of built days. `data` is the parsed channels.json. */
export function prepare(data) {
  const items = new Map();
  for (const c of data.channels) for (const it of c.items || []) items.set(it.uid, it);
  for (const a of data.ads || []) items.set(a.uid, a);
  return { data, items, pools: data.pools || {}, ads: (data.ads || []).map((a) => a.uid), cache: new Map() };
}

const poolItems = (ctx, names) => {
  const seen = new Set(), out = [];
  for (const n of names || []) for (const u of ctx.pools[n] || []) {
    const it = ctx.items.get(u);
    if (it && !seen.has(u)) { seen.add(u); out.push(it); }
  }
  return out;
};

/** Dayparts for the weekday, in order of start time, with absolute times. */
export function daypartsFor(channel, key) {
  const { weekday, start: dayStart } = dayBounds(key);
  return (channel.dayparts || [])
    .filter((d) => !d.days || d.days.includes(weekday))
    .map((d) => ({ ...d, startMs: clockToMs(key, d.start), endMs: clockToMs(key, d.end, true) }))
    .sort((a, b) => a.startMs - b.startMs)
    .map((d) => ({ ...d, startMs: Math.max(d.startMs, dayStart) }));
}

/**
 * Build the running order for a channel on a broadcast day.
 * Returns { key, start, end, slots }. Slots are contiguous from day start to day end:
 *   { kind: "item"|"ad"|"ident"|"announcer"|"card"|"closedown", start, end, item?, next?, filler?, part }
 * item: a programme or filler. ident: 4 s channel card before programme `next`.
 * announcer: 5 s card before rated programme `next`. card: "programmes will continue shortly".
 */
export function buildDay(ctx, channel, key) {
  const { start: dayStart, end: dayEnd } = dayBounds(key);
  const seed = hash(`${channel.number}|${key}`);
  const parts = daypartsFor(channel, key);
  const adOrder = shuffled(ctx.ads.map((u) => ctx.items.get(u)).filter(Boolean), seed ^ 0xa11);
  let adCursor = 0;
  const slots = [];
  const used = new Set();
  let cursor = dayStart, sinceBreak = 0, lastWasProgramme = false;
  const MS = 1000;
  const push = (s) => { slots.push(s); cursor = s.end; };

  const makeBreak = (part) => {
    if (!adOrder.length) return;
    let total = 0, scanned = 0;
    while (total < AD_BREAK_MIN && scanned < adOrder.length * 2) { // 2-3 minutes: each ad must still fit under the cap
      const ad = adOrder[adCursor++ % adOrder.length]; scanned++;
      if (ad.duration > AD_BREAK_MAX - total) continue;
      push({ kind: "ad", start: cursor, end: cursor + ad.duration * MS, item: ad, part: part.name });
      total += ad.duration;
    }
  };

  for (const part of parts) {
    if (cursor >= part.endMs) continue;
    if (cursor < part.startMs) push({ kind: "card", start: cursor, end: part.startMs, part: part.name });
    if (part.closedown) { push({ kind: "closedown", start: cursor, end: part.endMs, resume: part.end, part: part.name }); continue; }

    const order = shuffled(poolItems(ctx, part.pools), seed ^ hash(part.name + part.start));
    const fillers = shuffled(poolItems(ctx, part.fillers ? [part.fillers] : []), seed ^ hash("f" + part.start));
    let fillerPtr = 0;
    const limit = Math.min(part.endMs, dayEnd);

    for (let guard = 0; cursor < part.endMs - 1 * MS && guard < 20000; guard++) {
      if (part.ads && lastWasProgramme && sinceBreak >= AD_EVERY_SECONDS && part.endMs - cursor > 360 * MS) {
        makeBreak(part); sinceBreak = 0; lastWasProgramme = false; continue;
      }
      // Pick the next programme: first unused one that may start now and fits the daypart.
      const attempt = () => {
        let anyUnused = false;
        for (const it of order) {
          if (used.has(it.uid)) continue;
          anyUnused = true;
          const ps = cursor + IDENT_SECONDS * MS + (isRated(it) ? ANNOUNCER_SECONDS * MS : 0);
          if (!mayStart(it, ps) || !fits(it.duration, ps, part.endMs, part.overrun) || ps + it.duration * MS > dayEnd) continue;
          return { it, ps };
        }
        return anyUnused ? null : undefined;
      };
      let pick = attempt();
      if (pick === undefined) { for (const it of order) used.delete(it.uid); pick = attempt(); } // pool exhausted: cycle
      if (!pick && part.endMs - cursor > 600 * MS) { // nothing unused fits: repeat before showing a long gap
        for (const it of order) {
          const ps = cursor + IDENT_SECONDS * MS + (isRated(it) ? ANNOUNCER_SECONDS * MS : 0);
          if (mayStart(it, ps) && fits(it.duration, ps, part.endMs, part.overrun) && ps + it.duration * MS <= dayEnd) { pick = { it, ps }; break; }
        }
      }
      if (pick) {
        const { it } = pick;
        push({ kind: "ident", start: cursor, end: cursor + IDENT_SECONDS * MS, next: it, part: part.name });
        if (isRated(it)) push({ kind: "announcer", start: cursor, end: cursor + ANNOUNCER_SECONDS * MS, next: it, rating: it.advisory.rating, text: announcerText(it), part: part.name });
        push({ kind: "item", start: cursor, end: cursor + it.duration * MS, item: it, part: part.name });
        used.add(it.uid); sinceBreak += it.duration; lastWasProgramme = true;
        continue;
      }
      // No programme fits: a filler that fits, else a card to the end of the daypart.
      const remaining = limit - cursor;
      let f = null;
      for (let k = 0; k < fillers.length && !f; k++) {
        const c = fillers[(fillerPtr + k) % fillers.length];
        if (c.duration * MS <= remaining && c.duration >= 1) { f = c; fillerPtr = (fillerPtr + k + 1) % fillers.length; }
      }
      if (f) { push({ kind: "item", filler: true, start: cursor, end: cursor + f.duration * MS, item: f, part: part.name }); lastWasProgramme = false; continue; }
      push({ kind: "card", start: cursor, end: Math.max(limit, cursor + MS), part: part.name });
      lastWasProgramme = false;
    }
  }
  if (cursor < dayEnd) push({ kind: "card", start: cursor, end: dayEnd, part: "end" });
  return { key, start: dayStart, end: dayEnd, slots };
}

/** Built days are memoised per channel and date. */
export function getDay(ctx, channel, key) {
  const k = `${channel.number}|${key}`;
  let d = ctx.cache.get(k);
  if (!d) { d = buildDay(ctx, channel, key); ctx.cache.set(k, d); if (ctx.cache.size > 60) ctx.cache.delete(ctx.cache.keys().next().value); }
  return d;
}

/** What is on at `nowMs`? { slot, index, day, offset (s), remaining (s) } */
export function locate(ctx, channel, nowMs) {
  const day = getDay(ctx, channel, dayKeyOf(nowMs));
  let lo = 0, hi = day.slots.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (day.slots[mid].start <= nowMs) lo = mid; else hi = mid - 1; }
  const slot = day.slots[lo];
  return { slot, index: lo, day, offset: (nowMs - slot.start) / 1000, remaining: Math.max(0, (slot.end - nowMs) / 1000) };
}

/** The slot after `index` in `day`, rolling into the next broadcast day. */
export function slotAfter(ctx, channel, day, index) {
  if (index + 1 < day.slots.length) return day.slots[index + 1];
  return getDay(ctx, channel, nextKey(day.key)).slots[0];
}

/**
 * Guide rows: what's on now, then up to `count` more. Idents and announcers are not rows.
 * Consecutive ad slots collapse to one "Advertisements" row, consecutive fillers/cards to one "Interlude".
 * Row: { start, end, title, kind: "programme"|"ads"|"interlude"|"closedown", now, progress?, rating?, uid? }
 */
export function guideRowsAt(ctx, channel, nowMs, count) {
  const loc = locate(ctx, channel, nowMs);
  let day = loc.day, i = loc.index;
  const rows = [];
  const add = (row) => {
    const last = rows[rows.length - 1];
    if (last && last.kind === row.kind && (row.kind === "ads" || row.kind === "interlude")) { last.end = row.end; return; }
    rows.push(row);
  };
  for (let n = 0; n < 400 && rows.length < count + 1; n++) {
    const s = day.slots[i];
    const isNow = s.start <= nowMs && nowMs < s.end;
    if (s.kind === "item" && !s.filler) add({ kind: "programme", start: s.start, end: s.end, title: s.item.title, uid: s.item.uid, rating: s.item.advisory ? s.item.advisory.rating : null, now: isNow, progress: isNow ? (nowMs - s.start) / (s.end - s.start) : 0 });
    else if (s.kind === "ad") add({ kind: "ads", start: s.start, end: s.end, title: "Advertisements", now: isNow, progress: isNow ? (nowMs - s.start) / (s.end - s.start) : 0 });
    else if (s.kind === "item" || s.kind === "card") add({ kind: "interlude", start: s.start, end: s.end, title: "Interlude", now: isNow, progress: 0 });
    else if (s.kind === "closedown") add({ kind: "closedown", start: s.start, end: s.end, title: `Closedown. Programmes resume at ${s.resume}`, now: isNow, progress: 0 });
    i++;
    if (i >= day.slots.length) { day = getDay(ctx, channel, nextKey(day.key)); i = 0; }
  }
  // "now" row only when the current slot is itself a row; during an ident the next programme is just first up.
  return rows.slice(0, count + (rows[0] && rows[0].now ? 1 : 0));
}

/** Two-digit channel entry. State { buf } in, key in, result out. */
export const DIGIT_WINDOW_MS = 1500;
/**
 * entry.press(digit, nowMs) -> { tune: number|null, pending: "1-"|null }
 * First digit tunes at once (0 alone tunes nothing). A second digit within the window retunes to the
 * two-digit number if it exists, otherwise starts over with the new digit.
 */
export function createDigitEntry(isChannel) {
  let first = null, at = 0;
  return {
    press(d, now) {
      const n = Number(d);
      if (first !== null && now - at <= DIGIT_WINDOW_MS) {
        const two = first * 10 + n;
        first = null;
        if (isChannel(two)) return { tune: two, pending: null };
        // not a channel: treat as a fresh first digit below
      }
      if (n === 0) { first = null; return { tune: null, pending: null }; }
      first = n; at = now;
      return { tune: isChannel(n) ? n : null, pending: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].some((x) => isChannel(n * 10 + x)) ? `${n}-` : null };
    },
    reset() { first = null; },
  };
}
