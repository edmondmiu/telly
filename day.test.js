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

// ---- strands ------------------------------------------------------------------
const eps = Array.from({ length: 5 }, (_, i) => mk(`e${i + 1}`, 1800, { series: "Show", season: 1, episode: i + 1 }));
const strandWorld = (strands, extraItems = []) => D.prepare({
  pools: { main: ["m1", "m2", "m3", "m4"], fill: [], ads: [] },
  ads: [],
  channels: [{ number: 9, name: "S", items: [...eps, ...["m1", "m2", "m3", "m4"].map((u) => mk(u, 3000)), ...extraItems], strands, dayparts: [{ name: "all", start: "06:00", end: "06:00", pools: ["main"] }] }],
});
const WKD = [1, 2, 3, 4, 5];
const epFor = (key, days = WKD, offset = 0) => D.strandEpisode(eps, { days, offset }, key).uid;

test("strand episode: same date gives the same episode; next matching day advances by one", () => {
  assert.equal(epFor("2026-12-09"), epFor("2026-12-09"));
  const i = eps.findIndex((e) => e.uid === epFor("2026-12-09"));
  assert.equal(epFor("2026-12-10"), eps[(i + 1) % 5].uid);
});

test("strand episode: wraps at the end of the series", () => {
  const seen = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14"].map((k) => epFor(k));
  assert.equal(seen[5], seen[0]); // five weekdays later: back to the first
  assert.equal(new Set(seen.slice(0, 5)).size, 5);
});

test("strand episode: non-matching weekdays do not advance the count", () => {
  assert.equal(epFor("2026-12-11"), epFor("2026-12-11")); // Fri
  const fri = eps.findIndex((e) => e.uid === epFor("2026-12-11"));
  assert.equal(epFor("2026-12-14"), eps[(fri + 1) % 5].uid); // Mon follows Fri; Sat and Sun skipped
  assert.equal(D.countWeekdays("2026-12-11", "2026-12-14", WKD), 1);
  assert.equal(D.countWeekdays("2026-12-12", "2026-12-14", WKD), 0);
  assert.equal(D.countWeekdays("2026-12-14", "2026-12-11", WKD), -1);
});

test("strand episode: clock-change days count like any other", () => {
  assert.equal(D.countWeekdays("2026-03-27", "2026-03-30", [0, 1, 2, 3, 4, 5, 6]), 3);
  assert.equal(D.countWeekdays("2026-10-23", "2026-10-26", [0, 1, 2, 3, 4, 5, 6]), 3);
  const ctx = strandWorld([{ series: "Show", time: "21:00", days: [0, 1, 2, 3, 4, 5, 6] }]);
  for (const key of ["2026-03-28", "2026-03-29", "2026-10-24", "2026-10-25"]) {
    const day = D.buildDay(ctx, ctx.data.channels[0], key);
    const s = day.slots.find((x) => x.kind === "item" && x.item.series);
    assert.ok(s, key);
    assert.ok(s.start >= D.clockToMs(key, "21:00") && s.start < D.clockToMs(key, "21:00") + 3000e3, key); // delayed only if a programme overran it
  }
});

test("strands: placed at their time, titled in the guide, and their episode is kept out of the pool fill", () => {
  const ctx = strandWorld([{ series: "Show", time: "19:00", days: WKD }]);
  const ch = ctx.data.channels[0];
  const day = D.buildDay(ctx, ch, "2026-12-09");
  const items = day.slots.filter((s) => s.kind === "item");
  const st = items.find((s) => s.strand);
  assert.ok(st.start >= D.clockToMs("2026-12-09", "19:00") && st.start < D.clockToMs("2026-12-09", "19:00") + 3000e3);
  const rows = D.guideRowsAt(ctx, ch, st.start + 1000, 3);
  assert.match(rows[0].title, /^Show S1E\d: /);
  // contiguity
  for (let i = 1; i < day.slots.length; i++) assert.equal(day.slots[i].start, day.slots[i - 1].end);
  // a weekend has no strand
  assert.ok(!D.buildDay(ctx, ch, "2026-12-12").slots.some((s) => s.strand));
});

test("strands: an overrunning programme delays the strand until it ends; unknown series is skipped", () => {
  const ctx = strandWorld([{ series: "Show", time: "09:00", days: WKD }, { series: "Nothing", time: "12:00", days: WKD }]);
  const day = D.buildDay(ctx, ctx.data.channels[0], "2026-12-09");
  assert.ok(day.slots.some((s) => s.strand));
  assert.equal(day.slots.filter((s) => s.strand).length, 1);
  const i = day.slots.findIndex((s) => s.strand);
  assert.ok(day.slots[i].start >= D.clockToMs("2026-12-09", "09:00"));
});

test("strands: a rated strand outside the watershed is not placed", () => {
  const rated = [1, 2, 3].map((n) => mk(`r${n}`, 1800, { series: "Grim", season: 1, episode: n, advisory: { rating: "18", reason: "x" } }));
  const ctx = strandWorld([{ series: "Grim", time: "19:00", days: WKD }, { series: "Grim", time: "22:00", days: WKD }], rated);
  const day = D.buildDay(ctx, ctx.data.channels[0], "2026-12-09");
  const st = day.slots.filter((s) => s.strand);
  assert.equal(st.length, 1);
  assert.ok(st[0].start >= D.clockToMs("2026-12-09", "22:00"));
});

test("off air: slots, guide row and resume time", () => {
  const ctx = D.prepare({ pools: { main: ["m1"] }, ads: [], channels: [{ number: 3, name: "C", items: [mk("m1", 600)], dayparts: [
    { name: "off air", start: "06:00", end: "18:00", pools: [], offair: true, resume: "18:00" },
    { name: "on air", start: "18:00", end: "06:00", pools: ["main"] }] }] });
  const ch = ctx.data.channels[0];
  const at = D.clockToMs("2026-12-09", "10:00");
  const loc = D.locate(ctx, ch, at);
  assert.equal(loc.slot.kind, "offair");
  assert.equal(loc.slot.resume, "18:00");
  assert.equal(D.guideRowsAt(ctx, ch, at, 2)[0].title, "Off air. On air from 18:00");
  assert.notEqual(D.locate(ctx, ch, D.clockToMs("2026-12-09", "19:00")).slot.kind, "offair");
});

test("displayTitle: strips a series prefix left in the title", () => {
  assert.equal(D.displayTitle({ title: "Minder: S2E3 The Beer", series: "Minder", season: 2, episode: 3 }), "Minder S2E3: The Beer");
  assert.equal(D.displayTitle({ title: "The Beer", series: "Minder", season: 2, episode: 3 }), "Minder S2E3: The Beer");
  assert.equal(D.displayTitle({ title: "Plain" }), "Plain");
});

test("PG: announcer card and badge data, but no watershed restriction", () => {
  const pg = mk("pg1", 1500, { advisory: { rating: "PG", reason: "mild peril" } });
  const ctx = D.prepare({ pools: { main: ["pg1"], fill: [], ads: [] }, ads: [], channels: [{ number: 2, name: "P", items: [pg], dayparts: [{ name: "all", start: "06:00", end: "06:00", pools: ["main"] }] }] });
  const ch = ctx.data.channels[0];
  assert.equal(D.isRated(pg), false);
  assert.equal(D.hasAdvisory(pg), true);
  assert.ok(D.mayStart(pg, D.clockToMs("2026-12-09", "16:30")));
  assert.equal(D.announcerText(pg), "This episode deals with mild peril. Parents may wish to watch with children.");
  const day = D.buildDay(ctx, ch, "2026-12-09");
  const i = day.slots.findIndex((s) => s.kind === "announcer");
  assert.ok(i > 0 && day.slots[i].rating === "PG");
  assert.equal(day.slots[i].start, day.slots[i - 1].end); // announcer follows the ident
  assert.ok(day.slots.some((s) => s.kind === "item" && D.localParts(s.start).h === 16)); // teatime start allowed
  assert.equal(D.guideRowsAt(ctx, ch, D.clockToMs("2026-12-09", "12:00"), 2)[0].rating, "PG");
  const adult = mk("a1", 1500, { advisory: { rating: "15", reason: "violence" } });
  assert.match(D.announcerText(adult), /Suitable for adults/);
});

// ---- programme advisory substitution -------------------------------------------
const rated15 = (uid, dur, extra = {}) => mk(uid, dur, { advisory: { rating: "15", reason: "violence" }, ...extra });
const advWorld = (items, poolNames) => D.prepare({
  pools: { main: items.map((i) => i.uid), clean: poolNames },
  ads: [],
  channels: [{ number: 4, name: "A", items, dayparts: [{ name: "all", start: "06:00", end: "06:00", pools: ["main", "clean"] }] }],
});

test("advisory: skipsItem by mode", () => {
  const pg = mk("p", 60, { advisory: { rating: "PG", reason: "x" } }), r15 = rated15("r", 60), plain = mk("u", 60);
  assert.deepEqual(["all", "skip", "family"].map((m) => D.skipsItem(m, pg)), [false, false, true]);
  assert.deepEqual(["all", "skip", "family"].map((m) => D.skipsItem(m, r15)), [false, true, true]);
  assert.deepEqual(["all", "skip", "family"].map((m) => D.skipsItem(m, plain)), [false, false, false]);
});

test("advisory: a skipped episode becomes the next allowed episode of its series (wrapping)", () => {
  const e = [rated15("s1", 1800, { series: "X", season: 1, episode: 1 }), rated15("s2", 1800, { series: "X", season: 1, episode: 2 }), mk("s3", 1800, { series: "X", season: 1, episode: 3 }), mk("s4", 1800, { series: "X", season: 1, episode: 4 })];
  const ctx = advWorld(e, []);
  const ch = ctx.data.channels[0];
  const slot = { kind: "item", item: e[0], start: 1e9, end: 1e9 + 1800e3 };
  assert.equal(D.substitutePlan(ctx, ch, "skip", slot)[0].item.uid, "s3");
  assert.equal(D.substitutePlan(ctx, ch, "skip", { ...slot, item: e[3] , start: 5e9, end: 5e9 + 1800e3 }).length, 1); // allowed item never needs a plan; just same-slot card/ep
  // wraps: skipping the last, allowed first
  const e2 = [mk("a1", 1800, { series: "Y", season: 1, episode: 1 }), mk("a2", 1800, { series: "Y", season: 1, episode: 2 }), rated15("a3", 1800, { series: "Y", season: 1, episode: 3 })];
  const c2 = advWorld(e2, []);
  assert.equal(D.substitutePlan(c2, c2.data.channels[0], "skip", { item: e2[2], start: 0, end: 1800e3 })[0].item.uid, "a1");
});

test("advisory: shorter substitute episode leaves a card, longer one is cut at the slot end", () => {
  const long = mk("L", 3000, { series: "Z", season: 1, episode: 2 }), short = mk("S", 600, { series: "Z", season: 1, episode: 2 });
  const skipped = rated15("K", 1800, { series: "Z", season: 1, episode: 1 });
  const slot = { item: skipped, start: 1e6, end: 1e6 + 1800e3 };
  let ctx = advWorld([skipped, short], []);
  let plan = D.substitutePlan(ctx, ctx.data.channels[0], "skip", slot);
  assert.equal(plan.length, 2);
  assert.equal(plan[0].item.uid, "S"); assert.ok(!plan[0].cut); assert.equal(plan[0].end, slot.start + 600e3);
  assert.ok(!plan[1].item); assert.equal(plan[1].end, slot.end);
  ctx = advWorld([skipped, long], []);
  plan = D.substitutePlan(ctx, ctx.data.channels[0], "skip", { ...slot, start: 2e6, end: 2e6 + 1800e3 });
  assert.equal(plan.length, 1); assert.ok(plan[0].cut); assert.equal(plan[0].end, 2e6 + 1800e3);
});

test("advisory: no series (or none allowed) chains short unrated pool items, deterministic, contiguous, ending in a card", () => {
  const skipped = rated15("K", 1800);
  const shorts = [300, 420, 600, 900].map((d, i) => mk(`c${i}`, d));
  const ctx = advWorld([skipped, ...shorts, mk("big", 5000)], []);
  const ch = ctx.data.channels[0];
  const slot = { item: skipped, start: 7e6, end: 7e6 + 1800e3 };
  const a = D.substitutePlan(ctx, ch, "skip", slot);
  const b = D.substitutePlan(D.prepare(ctx.data), ch, "skip", slot);
  assert.equal(JSON.stringify(a.map((s) => [s.start, s.end, s.item && s.item.uid])), JSON.stringify(b.map((s) => [s.start, s.end, s.item && s.item.uid])));
  assert.equal(a[0].start, slot.start); assert.equal(a.at(-1).end, slot.end);
  for (let i = 1; i < a.length; i++) assert.equal(a[i].start, a[i - 1].end);
  assert.ok(a.filter((s) => s.item).every((s) => !D.hasAdvisory(s.item) && s.item.uid !== "big" && s.item.uid !== "K"));
  assert.ok(a.filter((s) => s.item).length >= 2);
  // a series with no allowed episode also falls back to the pool
  const only = [rated15("o1", 1800, { series: "Q", season: 1, episode: 1 }), rated15("o2", 1800, { series: "Q", season: 1, episode: 2 })];
  const c3 = advWorld([...only, ...shorts], []);
  assert.ok(D.substitutePlan(c3, c3.data.channels[0], "skip", { item: only[0], start: 1, end: 1 + 1800e3 }).some((s) => s.item && /^c/.test(s.item.uid)));
});

test("advisory: guide shows the substitute or 'Family viewing alternative'; mode all is unchanged", () => {
  const skipped = rated15("K", 1800), clean = mk("c0", 600);
  const ctx = D.prepare({ pools: { main: ["K", "c0"] }, ads: [], channels: [{ number: 4, name: "A", items: [skipped, clean], dayparts: [{ name: "late", start: "21:00", end: "23:00", pools: ["main"] }] }] });
  const ch = ctx.data.channels[0];
  const day = D.buildDay(ctx, ch, "2026-12-09");
  const slot = day.slots.find((s) => s.kind === "item" && s.item.uid === "K");
  assert.ok(slot);
  const at = slot.start + 1000;
  assert.equal(D.guideRowsAt(ctx, ch, at, 1)[0].title, "K");
  assert.equal(D.guideRowsAt(ctx, ch, at, 1, "family")[0].title, "c0");
});

// ---- round 4 ---------------------------------------------------------------------
import { fourDayparts } from "./scripts/four-dayparts.mjs";

test("strands start on time: nothing overruns into a strand, even at a daypart boundary", () => {
  const items = ["m1", "m2", "m3", "m4"].map((u, i) => mk(u, 2400 + i * 700));
  const st = [1, 2, 3, 4, 5].map((n) => mk(`t${n}`, 1700, { series: "T", season: 1, episode: n }));
  const ctx = D.prepare({ pools: { a: ["m1", "m2", "m3", "m4"] }, ads: [], channels: [{ number: 6, name: "T", items: [...items, ...st], strands: [{ series: "T", time: "21:00", days: [0, 1, 2, 3, 4, 5, 6] }],
    dayparts: [{ name: "eve", start: "06:00", end: "21:00", pools: ["a"], fillers: "none" }, { name: "night", start: "21:00", end: "06:00", pools: ["a"] }] }] });
  for (let d = 1; d <= 20; d++) {
    const key = `2026-12-${String(d).padStart(2, "0")}`;
    const day = D.buildDay(ctx, ctx.data.channels[0], key);
    const s = day.slots.find((x) => x.strand);
    assert.equal(s.start, D.clockToMs(key, "21:00"), key);
  }
});

test("advisory: with no pool item fitting and over a minute left, the next candidate is cut at the slot end", () => {
  const skipped = rated15("K", 1800), big = mk("big", 5000), small = mk("sm", 600);
  const ctx = advWorld([skipped, small, big], []);
  const slot = { item: skipped, start: 0, end: 1800e3 };
  const plan = D.substitutePlan(ctx, ctx.data.channels[0], "skip", slot);
  assert.equal(plan[0].item.uid, "sm");
  const last = plan.at(-1);
  assert.equal(last.item.uid, "big"); assert.ok(last.cut); assert.equal(last.end, slot.end);
  for (let i = 1; i < plan.length; i++) assert.equal(plan[i].start, plan[i - 1].end);
  // under a minute left: a card, not a cut
  const k2 = rated15("K2", 1230), c2 = advWorld([k2, mk("a", 1200), big], []);
  const tail = D.substitutePlan(c2, c2.data.channels[0], "skip", { item: k2, start: 0, end: 1230e3 });
  assert.ok(!tail.at(-1).item && !tail.some((s) => s.cut));
});

test("displayTitle: a null season shows no SxEy code", () => {
  assert.equal(D.displayTitle({ title: "Part Two", series: "Doc", season: null, episode: 2 }), "Doc: Part Two");
  assert.equal(D.displayTitle({ title: "Doc", series: "Doc", season: null, episode: 2 }), "Doc");
  assert.equal(D.displayTitle({ title: "X", series: "Doc", season: 3, episode: 2 }), "Doc S3E2: X");
});

test("TELLY FOUR dayparts: Friday night and late film only when their lists exist", () => {
  assert.deepEqual(fourDayparts({}).map((p) => p.name), ["daytime", "night"]);
  const parts = fourDayparts({ friday: true, lateFilm: true });
  const films = parts.filter((p) => p.name === "late film"), fri = parts.filter((p) => p.name === "friday night");
  assert.deepEqual(films[0].days, [5, 6]); assert.deepEqual(fri[0].days, [5]);
  const fr = mk("fr1", 1300), fr2 = mk("fr2", 1400), adult = mk("fr3", 1500, { advisory: { rating: "15", reason: "x" } });
  const film = mk("film", 6000, { subs: "embedded" });
  const ctx = D.prepare({ pools: { "four-clean": ["fr1"], comedy: ["fr1"], "scifi-clean": ["fr1"], "four-all": ["fr1"], "four-extra": [], scifi: ["fr1"], "four-friday": ["fr1", "fr2", "fr3"], "four-latefilm": ["film"], pif: [] }, ads: [], channels: [{ number: 4, name: "F", items: [fr, fr2, adult, film], dayparts: parts }] });
  const ch = ctx.data.channels[0];
  const fri20 = D.buildDay(ctx, ch, "2026-12-11"); // a Friday
  const slotAt = (day, hhmm, key) => D.locate(ctx, ch, D.clockToMs(key, hhmm)).slot;
  const s2030 = slotAt(fri20, "20:30", "2026-12-11");
  assert.ok(["fr1", "fr2"].includes((s2030.item || s2030.next || {}).uid) || s2030.kind === "ad" || s2030.kind === "card");
  for (const s of fri20.slots.filter((x) => x.kind === "item" && x.item.uid === "fr3")) assert.ok(D.localParts(s.start).h >= 21 || D.localParts(s.start).h < 6); // rated only after 21:00
  assert.ok(fri20.slots.some((s) => s.kind === "item" && s.item.uid === "film" && D.localParts(s.start).h >= 23 - 0));
  const sat = D.buildDay(ctx, ch, "2026-12-12");
  assert.ok(sat.slots.some((s) => s.kind === "item" && s.item.uid === "film"));
  const thu = D.buildDay(ctx, ch, "2026-12-10");
  assert.ok(!thu.slots.some((s) => s.kind === "item" && s.item.uid === "film"));
  assert.ok(!D.buildDay(ctx, ch, "2026-12-13").slots.some((s) => s.kind === "item" && s.item.uid === "film")); // Sunday
});
