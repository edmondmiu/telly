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
