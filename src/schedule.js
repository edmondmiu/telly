// Pure schedule maths. No DOM, no clock: pass the time in.

/** Length of one full loop in seconds: every item plus a gap after each. */
export function loopLength(items, gap) {
  return items.reduce((sum, it) => sum + it.duration + gap, 0);
}

/**
 * Where is the channel at time `nowMs`?
 * Returns { kind: "item"|"ident", index, offset, remaining, untilNext }
 *  - item: `index` is playing, `offset` seconds in, `remaining` seconds left
 *  - ident: the card before item `index`, `remaining` seconds of ident left
 *  - untilNext: seconds until the next slot (item or ident) begins
 */
export function locate(items, gap, epochMs, nowMs) {
  const L = loopLength(items, gap);
  let p = (((nowMs - epochMs) / 1000) % L + L) % L;
  for (let i = 0; i < items.length; i++) {
    const d = items[i].duration;
    if (p < d) return { kind: "item", index: i, offset: p, remaining: d - p, untilNext: d - p };
    p -= d;
    if (p < gap) {
      const next = (i + 1) % items.length;
      return { kind: "ident", index: next, offset: p, remaining: gap - p, untilNext: gap - p };
    }
    p -= gap;
  }
  return { kind: "item", index: 0, offset: 0, remaining: items[0].duration, untilNext: items[0].duration };
}

/** Direct archive.org download URL for an item. */
export function videoUrl(item) {
  return `https://archive.org/download/${encodeURIComponent(item.id)}/${encodeURIComponent(item.file)}`;
}

/**
 * What's on at `nowMs`, and the next `n` items after it.
 * current: the item playing now ({ index, startMs, endMs, progress 0..1 }) or null during an ident gap.
 * next: the following items as { index, startMs }, in order, wrapping the loop.
 */
export function guideAt(items, gap, epochMs, nowMs, n) {
  const loc = locate(items, gap, epochMs, nowMs);
  let current = null, nextIndex, nextStart;
  if (loc.kind === "item") {
    const d = items[loc.index].duration;
    const startMs = nowMs - loc.offset * 1000;
    current = { index: loc.index, startMs, endMs: startMs + d * 1000, progress: loc.offset / d };
    nextIndex = (loc.index + 1) % items.length;
    nextStart = startMs + (d + gap) * 1000;
  } else {
    nextIndex = loc.index;
    nextStart = nowMs + loc.remaining * 1000;
  }
  const next = [];
  for (let k = 0; k < n; k++) {
    next.push({ index: nextIndex, startMs: nextStart });
    nextStart += (items[nextIndex].duration + gap) * 1000;
    nextIndex = (nextIndex + 1) % items.length;
  }
  return { current, next };
}

/**
 * Rows for a channel's guide page: what's on now, then the next `nextCount` entries.
 * Consecutive ad items collapse into a single "Advertisements" row.
 * Each row: { now, ad, title, start (ms), progress? , index }
 */
export function guideRows(items, gap, epochMs, nowMs, nextCount) {
  const g = guideAt(items, gap, epochMs, nowMs, nextCount + 12);
  const rows = [];
  const push = (it, index, start, extra) => {
    const ad = it.kind === "ad", last = rows[rows.length - 1];
    if (ad && last && last.ad) return;
    rows.push({ ad, index, title: ad ? "Advertisements" : it.title, start, ...extra });
  };
  if (g.current) push(items[g.current.index], g.current.index, g.current.startMs, { now: true, progress: g.current.progress });
  for (const n of g.next) push(items[n.index], n.index, n.startMs, { now: false });
  return rows.slice(0, nextCount + (g.current ? 1 : 0));
}
