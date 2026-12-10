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
