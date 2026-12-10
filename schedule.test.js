import test from "node:test";
import assert from "node:assert/strict";
import { loopLength, locate, videoUrl } from "./src/schedule.js";

const items = [{ id: "a", file: "a b.mp4", duration: 30 }, { id: "b", file: "b.mp4", duration: 20 }];
const epoch = Date.parse("2026-01-01T00:00:00Z");
const at = (s) => epoch + s * 1000;

test("loop length includes a gap after each item", () => {
  assert.equal(loopLength(items, 4), 58);
});

test("start of loop is item 0 at offset 0", () => {
  const r = locate(items, 4, epoch, at(0));
  assert.deepEqual([r.kind, r.index, r.offset], ["item", 0, 0]);
});

test("mid item", () => {
  const r = locate(items, 4, epoch, at(10));
  assert.equal(r.kind, "item");
  assert.equal(r.remaining, 20);
});

test("ident between items points at the next item", () => {
  const r = locate(items, 4, epoch, at(32));
  assert.deepEqual([r.kind, r.index, r.remaining], ["ident", 1, 2]);
});

test("second item and wrap-around", () => {
  assert.equal(locate(items, 4, epoch, at(40)).index, 1);
  const w = locate(items, 4, epoch, at(58 * 5 + 1));
  assert.deepEqual([w.kind, w.index, w.offset], ["item", 0, 1]);
  assert.equal(locate(items, 4, epoch, at(56)).index, 0); // final ident leads back to item 0
});

test("times before the epoch still land in the loop", () => {
  assert.equal(locate(items, 4, epoch, at(-1)).kind, "ident");
});

test("video url encodes the file name", () => {
  assert.equal(videoUrl(items[0]), "https://archive.org/download/a/a%20b.mp4");
});

import { guideAt } from "./src/schedule.js";

test("guide: current item, progress and next items with start times", () => {
  const g = guideAt(items, 4, epoch, at(10), 3);
  assert.equal(g.current.index, 0);
  assert.equal(g.current.startMs, at(0));
  assert.equal(g.current.endMs, at(30));
  assert.ok(Math.abs(g.current.progress - 1 / 3) < 1e-9);
  assert.deepEqual(g.next.map((x) => [x.index, x.startMs]), [[1, at(34)], [0, at(58)], [1, at(92)]]);
});

test("guide: during an ident nothing is current and the next starts after it", () => {
  const g = guideAt(items, 4, epoch, at(32), 2);
  assert.equal(g.current, null);
  assert.deepEqual(g.next.map((x) => [x.index, x.startMs]), [[1, at(34)], [0, at(58)]]);
});

test("guide: first next item matches what locate will play", () => {
  const g = guideAt(items, 4, epoch, at(10), 1);
  const l = locate(items, 4, epoch, g.next[0].startMs);
  assert.deepEqual([l.kind, l.index, l.offset], ["item", 1, 0]);
});
