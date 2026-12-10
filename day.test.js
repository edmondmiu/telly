import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "./src/day.js";

const real = JSON.parse(readFileSync(new URL("./public/channels.json", import.meta.url)));

// A small synthetic world for exact assertions.
const mk = (uid, dur, extra = {}) => ({ uid, id: uid, file: uid + ".mp4", title: uid, duration: dur, ...extra });
const adItems = [mk("ad1", 30, { kind: "ad" }), mk("ad2", 45, { kind: "ad" }), mk("ad3", 60, { kind: "ad" })];
const synth = (dayparts, items, extra = {}) => D.prepare({
  pools: { main: items.map((i) => i.uid), fill: ["f1"], ads: adItems.map((a) => a.uid), ...extra.pools },
  ads: adItems,
  channels: [{ number: 7, name: "T", items: [...items, mk("f1", 20)], dayparts }],
});

test("day boundaries: normal day is 24 h from 06:00 London", () => {
  const b = D.dayBounds("2026-12-09");
  assert.equal(b.start, Date.parse("2026-12-09T06:00:00Z"));
  assert.equal(b.end - b.start, 24 * 3600e3);
  assert.equal(b.weekday, 3); // Wednesday
});

test("day boundaries: clocks forward (28 Mar 2026) gives a 23 h day, summer 06:00 is 05:00Z", () => {
  const b = D.dayBounds("2026-03-28");
  assert.equal((b.end - b.start) / 3600e3, 23);
  assert.equal(b.end, Date.parse("2026-03-29T05:00:00Z"));
  assert.equal(D.dayBounds("2026-03-29").start, Date.parse("2026-03-29T05:00:00Z"));
});

test("day boundaries: clocks back (24 Oct 2026) gives a 25 h day", () => {
  const b = D.dayBounds("2026-10-24");
  assert.equal((b.end - b.start) / 3600e3, 25);
  assert.equal(b.end, Date.parse("2026-10-25T06:00:00Z"));
});

test("dayKeyOf: 02:00 belongs to the previous broadcast day; 06:00 starts a new one", () => {
  assert.equal(D.dayKeyOf(Date.parse("2026-12-10T02:00:00Z")), "2026-12-09");
  assert.equal(D.dayKeyOf(Date.parse("2026-12-10T05:59:59Z")), "2026-12-09");
  assert.equal(D.dayKeyOf(Date.parse("2026-12-10T06:00:00Z")), "2026-12-10");
  assert.equal(D.dayKeyOf(Date.parse("2026-07-10T04:59:59Z")), "2026-07-09"); // BST: 05:59 local
  assert.equal(D.dayKeyOf(Date.parse("2026-07-10T05:00:00Z")), "2026-07-10");
});

test("clockToMs maps wall clock to instants, including after midnight and DST", () => {
  assert.equal(D.clockToMs("2026-03-28", "21:00"), Date.parse("2026-03-28T21:00:00Z"));
  assert.equal(D.clockToMs("2026-03-28", "00:30"), Date.parse("2026-03-29T00:30:00Z")); // clocks change at 01:00, so 00:30 is still GMT
  assert.equal(D.clockToMs("2026-03-28", "06:00", true), Date.parse("2026-03-29T05:00:00Z"));
  assert.equal(D.clockToMs("2026-07-01", "21:00"), Date.parse("2026-07-01T20:00:00Z"));
});

test("determinism: same channel and date build the same day; another date differs", () => {
  const ch = real.channels.find((c) => c.number === 1);
  const a = D.buildDay(D.prepare(real), ch, "2026-12-09");
  const b = D.buildDay(D.prepare(real), ch, "2026-12-09");
  const sig = (d) => d.slots.map((s) => `${s.kind}:${s.item ? s.item.uid : ""}:${s.start}`).join("|");
  assert.equal(sig(a), sig(b));
  assert.notEqual(sig(a), sig(D.buildDay(D.prepare(real), ch, "2026-12-10")));
});

test("every real channel is contiguous over every weekday and covers the whole broadcast day", () => {
  const ctx = D.prepare(real);
  for (const ch of real.channels) for (const key of ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-03-28", "2026-10-24"]) {
    const day = D.getDay(ctx, ch, key);
    assert.equal(day.slots[0].start, day.start, `${ch.name} ${key} start`);
    assert.equal(day.slots.at(-1).end, day.end, `${ch.name} ${key} end`);
    for (let i = 1; i < day.slots.length; i++) assert.equal(day.slots[i].start, day.slots[i - 1].end, `${ch.name} ${key} gap at ${i}`);
    const dead = day.slots.filter((s) => s.kind === "card").reduce((n, s) => n + s.end - s.start, 0);
    assert.ok(dead < 20 * 60e3, `${ch.name} ${key}: ${dead / 60e3} min of dead-air cards`);
  }
});

test("no repeat within a day when the pool is big enough", () => {
  const ctx = D.prepare(real);
  const ch = real.channels.find((c) => c.number === 6); // GAME SHOWS, 70 items
  const uids = D.getDay(ctx, ch, "2026-12-09").slots.filter((s) => s.kind === "item" && !s.filler).map((s) => s.item.uid);
  assert.equal(new Set(uids).size, uids.length);
});

test("watershed: 15 and 18 items never start before 21:00 or after 05:30; announcer card precedes them", () => {
  assert.equal(D.watershedOk(Date.parse("2026-12-09T20:59:00Z")), false);
  assert.equal(D.watershedOk(Date.parse("2026-12-09T21:00:00Z")), true);
  assert.equal(D.watershedOk(Date.parse("2026-12-10T05:29:00Z")), true);
  assert.equal(D.watershedOk(Date.parse("2026-12-10T05:30:00Z")), false);
  assert.equal(D.watershedOk(Date.parse("2026-07-09T19:59:00Z")), false); // 20:59 BST
  assert.equal(D.watershedOk(Date.parse("2026-07-09T20:00:00Z")), true); // 21:00 BST
  const ctx = D.prepare(real);
  let seen = 0;
  for (const ch of real.channels) for (const key of ["2026-12-09", "2026-12-12", "2026-07-15"]) {
    const slots = D.getDay(ctx, ch, key).slots;
    slots.forEach((s, i) => {
      if (s.kind === "item" && D.isRated(s.item)) {
        seen++;
        assert.ok(D.watershedOk(s.start), `${ch.name} ${key}: ${s.item.title} starts at ${new Date(s.start).toISOString()}`);
        assert.equal(slots[i - 1].kind, "announcer");
        assert.equal(slots[i - 1].end - slots[i - 1].start, D.ANNOUNCER_SECONDS * 1000);
        assert.match(slots[i - 1].text, /^The following programme contains .+\. Suitable for adults\.$/);
      }
    });
  }
  assert.ok(seen > 0, "no rated items scheduled at all in the sample");
});

test("a daytime-only pool of rated items shows no rated programme", () => {
  const rated = mk("r1", 600, { advisory: { rating: "18", reason: "x" } });
  const ctx = synth([{ name: "all", start: "06:00", end: "06:00", pools: ["main"], fillers: "fill" }], [rated]);
  const day = D.getDay(ctx, ctx.data.channels[0], "2026-12-09");
  for (const s of day.slots) if (s.kind === "item" && !s.filler) assert.ok(D.watershedOk(s.start));
});

test("overrun rule: up to 50% of an item's length past the daypart end, no more", () => {
  const end = Date.parse("2026-12-09T12:00:00Z");
  assert.equal(D.fits(100, end - 50e3, end), true); // overrun 50 s = 50%
  assert.equal(D.fits(100, end - 49e3, end), false); // 51 s over
  assert.equal(D.fits(100, end - 100e3, end), true);
  assert.equal(D.fits(100, end + 1e3, end), false);
});

test("overrun in a built day: a 100-min item may start 50 min before the daypart end, next daypart yields", () => {
  const long = mk("long", 6000);
  const ctx = synth([
    { name: "a", start: "06:00", end: "07:00", pools: ["main"] },
    { name: "b", start: "07:00", end: "08:00", pools: ["main"] },
    { name: "c", start: "08:00", end: "06:00", pools: ["main"], fillers: "fill" },
  ], [long, mk("l2", 6000), mk("l3", 6000)]);
  const day = D.getDay(ctx, ctx.data.channels[0], "2026-12-09");
  const progs = day.slots.filter((s) => s.kind === "item" && !s.filler);
  assert.ok(progs.length >= 2);
  // first programme starts at 06:00:04 and runs 100 min: it overran the 07:00 end by 40 min, so no ident-less dead air
  assert.equal(progs[0].end - progs[0].start, 6000e3);
  assert.ok(progs[0].end > Date.parse("2026-12-09T07:00:00Z"));
  assert.ok(progs[0].end - Date.parse("2026-12-09T07:00:00Z") <= 3000e3);
  assert.equal(day.slots.find((s) => s.start === progs[0].end || s.start === progs[0].end).start, progs[0].end);
});

test("short remainder is filled with fillers, then a card, never dead air", () => {
  const ctx = synth([{ name: "a", start: "06:00", end: "06:30", pools: ["main"], fillers: "fill" }, { name: "b", start: "06:30", end: "06:00", pools: [] }], [mk("p1", 1500), mk("p2", 1500)]);
  const day = D.getDay(ctx, ctx.data.channels[0], "2026-12-09");
  for (let i = 1; i < day.slots.length; i++) assert.equal(day.slots[i].start, day.slots[i - 1].end);
  assert.ok(day.slots.some((s) => s.filler));
});

test("ads: breaks of 2-3 minutes at boundaries about every 15 min of programme, only on ad dayparts", () => {
  const items = Array.from({ length: 10 }, (_, i) => mk("p" + i, 600));
  const withAds = synth([{ name: "a", start: "06:00", end: "06:00", pools: ["main"], ads: true }], items);
  const day = D.getDay(withAds, withAds.data.channels[0], "2026-12-09");
  const idx = day.slots.map((s, i) => (s.kind === "ad" && day.slots[i - 1].kind !== "ad" ? i : -1)).filter((i) => i >= 0);
  assert.ok(idx.length >= 1);
  for (const i of idx) {
    assert.notEqual(day.slots[i - 1].kind, "ident");
    let j = i, total = 0;
    while (day.slots[j] && day.slots[j].kind === "ad") { total += (day.slots[j].end - day.slots[j].start) / 1000; j++; }
    assert.ok(total >= 120 && total <= 180, `break ${total}s`);
  }
  const without = synth([{ name: "a", start: "06:00", end: "06:00", pools: ["main"] }], items);
  assert.equal(D.getDay(without, without.data.channels[0], "2026-12-09").slots.some((s) => s.kind === "ad"), false);
});

test("ident cards are 4 s and precede each programme", () => {
  const ctx = D.prepare(real);
  const slots = D.getDay(ctx, real.channels[0], "2026-12-09").slots;
  slots.forEach((s, i) => {
    if (s.kind === "item" && !s.filler) {
      const before = slots[i - 1].kind === "announcer" ? slots[i - 2] : slots[i - 1];
      assert.equal(before.kind, "ident");
      assert.equal(before.end - before.start, 4000);
    }
  });
});

test("closedown on TELLY ONE and TELLY TWO from 00:30 to 06:00 only; other channels run through the night", () => {
  const ctx = D.prepare(real);
  for (const ch of real.channels) {
    const day = D.getDay(ctx, ch, "2026-12-09");
    const cd = day.slots.filter((s) => s.kind === "closedown");
    if (ch.number <= 2) {
      assert.equal(cd.length, 1);
      const nominal = Date.parse("2026-12-10T00:30:00Z"); // a late programme may overrun it (overrun rule)
      assert.ok(cd[0].start >= nominal - 60e3 && cd[0].start <= nominal + 90 * 60e3);
      assert.equal(cd[0].end, Date.parse("2026-12-10T06:00:00Z"));
      assert.equal(cd[0].resume, "06:00");
    } else assert.equal(cd.length, 0, ch.name);
  }
  const at = D.locate(ctx, real.channels[0], Date.parse("2026-12-10T02:00:00Z"));
  assert.equal(at.slot.kind, "closedown");
});

test("TELLY ONE weekday 16:00 is children's, from the kids pool", () => {
  const ctx = D.prepare(real), ch = real.channels[0];
  const kids = new Set(real.pools.kids);
  for (const d of ["2026-12-07", "2026-12-08", "2026-12-09"]) {
    const l = D.locate(ctx, ch, Date.parse(d + "T16:00:00Z"));
    assert.equal(l.slot.part, "children's");
    if (l.slot.kind === "item" && !l.slot.filler) assert.ok(kids.has(l.slot.item.uid));
  }
});

test("locate returns the slot with offset and remaining", () => {
  const ctx = D.prepare(real), ch = real.channels[5];
  const t = Date.parse("2026-12-09T10:00:00Z");
  const l = D.locate(ctx, ch, t);
  assert.ok(l.slot.start <= t && t < l.slot.end);
  assert.ok(Math.abs(l.offset + l.remaining - (l.slot.end - l.slot.start) / 1000) < 1e-6);
});

test("guide rows: now plus next, ads collapsed, rated marked", () => {
  const ctx = D.prepare(real), ch = real.channels[2];
  const rows = D.guideRowsAt(ctx, ch, Date.parse("2026-12-09T22:00:00Z"), 6);
  assert.ok(rows.length >= 6);
  for (let i = 1; i < rows.length; i++) assert.ok(!(rows[i].kind === "ads" && rows[i - 1].kind === "ads"));
  assert.ok(rows.some((r) => r.rating === "15"));
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].start >= rows[i - 1].end - 1);
});

test("two-digit entry: first digit tunes at once, a second digit within 1.5 s retunes", () => {
  const e = D.createDigitEntry((n) => n >= 1 && n <= 12);
  assert.deepEqual(e.press(1, 1000), { tune: 1, pending: "1-" });
  assert.deepEqual(e.press(1, 2000), { tune: 11, pending: null });
  assert.deepEqual(e.press(1, 10000), { tune: 1, pending: "1-" });
  assert.deepEqual(e.press(2, 10000 + 1500), { tune: 12, pending: null }); // exactly at the window edge
  assert.deepEqual(e.press(1, 20000), { tune: 1, pending: "1-" });
  assert.deepEqual(e.press(2, 20000 + 1501), { tune: 2, pending: null }); // too late: a fresh single digit
  assert.deepEqual(e.press(1, 30000), { tune: 1, pending: "1-" });
  assert.deepEqual(e.press(0, 30500), { tune: 10, pending: null });
  assert.deepEqual(e.press(5, 40000), { tune: 5, pending: null });
  assert.deepEqual(e.press(0, 41000), { tune: null, pending: null }); // 0 alone does nothing
  assert.deepEqual(e.press(1, 50000), { tune: 1, pending: "1-" });
  assert.deepEqual(e.press(3, 50100), { tune: 3, pending: null }); // 13 does not exist
});

test("every item has a unique uid and pools only reference known uids", () => {
  const all = [...real.channels.flatMap((c) => c.items), ...real.ads];
  const uids = all.map((i) => i.uid);
  assert.equal(new Set(uids).size, uids.length);
  const known = new Set(uids);
  for (const [name, list] of Object.entries(real.pools)) for (const u of list) assert.ok(known.has(u), `${name}: ${u}`);
  assert.equal(real.channels.length, 12);
  assert.ok(real.channels.filter((c) => c.items.some((i) => i.uid.startsWith("young-ones-"))).length === 1);
});
