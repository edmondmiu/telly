#!/usr/bin/env node
// Build content/channels.generated.json from content/curated.json and content/adbreaks.json.
// Usage: node scripts/build-channels.mjs
// Requires ffprobe on PATH. No dependencies. Node 22.
//
// Rights gate (exit 1 on any failure):
//   - every item needs rights_basis and rights_evidence
//   - rights_basis "crown-expired" and "ogl" are allowed everywhere
//   - rights_basis "takedown" is allowed only inside a channel flagged "takedown": true
//     (and in adbreaks.json, which must itself carry "takedown": true)
//
// Ad breaks: every archive channel except those flagged "ads": false gets a break
// roughly every 15 minutes of programme time, at item boundaries only, made of
// 2-3 minutes of ads drawn deterministically (seeded by channel number) from the pool.
// Inserted items carry "kind": "ad".
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BREAK_EVERY = 15 * 60; // seconds of programme time between breaks
const BREAK_MIN = 120;
const BREAK_MAX = 180;
const CONCURRENCY = 8;

const load = (file) => JSON.parse(readFileSync(join(root, 'content', file), 'utf8'));

const curated = load('curated.json');
const adPool = load('adbreaks.json');

// ---- rights gate ------------------------------------------------------------
const errors = [];
function checkItem(where, it, takedownOk) {
  if (!it.rights_basis || !String(it.rights_evidence || '').trim()) {
    errors.push(`${where}/${it.id}: missing rights_basis or rights_evidence`);
  } else if (it.rights_basis === 'takedown') {
    if (!takedownOk) errors.push(`${where}/${it.id}: "takedown" basis outside a takedown-flagged channel`);
  } else if (!['crown-expired', 'ogl'].includes(it.rights_basis)) {
    errors.push(`${where}/${it.id}: unknown rights_basis "${it.rights_basis}"`);
  }
}
for (const ch of curated) for (const it of ch.items) checkItem(`ch${ch.number}`, it, ch.takedown === true);
for (const it of adPool.items) checkItem('adbreaks', it, adPool.takedown === true);
if (errors.length) {
  console.error('RIGHTS CHECK FAILED:\n  ' + errors.join('\n  '));
  process.exit(1);
}

// ---- ffprobe ---------------------------------------------------------------
function probe(item) {
  const url = `https://archive.org/download/${encodeURIComponent(item.id)}/${item.file.split('/').map(encodeURIComponent).join('/')}`;
  return new Promise((resolve, reject) => {
    const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type', '-of', 'json', url], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), 120000);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(err.trim().split('\n')[0] || `ffprobe exit ${code}`));
      try {
        const j = JSON.parse(out);
        const video = (j.streams || []).find((s) => s.codec_type === 'video');
        if (!video || video.codec_name !== 'h264') return reject(new Error(`codec ${video ? video.codec_name : 'none'}, not h264`));
        const d = Number(j.format && j.format.duration);
        if (!Number.isFinite(d) || d <= 0) return reject(new Error('no duration'));
        resolve(Math.round(d * 10) / 10);
      } catch (e) {
        reject(e);
      }
    });
  });
}

async function probeAll(items) {
  const results = new Map();
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const it = items[next++];
      const key = `${it.id}/${it.file}`;
      if (results.has(key)) continue;
      try {
        results.set(key, { ok: true, duration: await probe(it) });
      } catch (e) {
        results.set(key, { ok: false, error: e.message });
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

// ---- deterministic PRNG (mulberry32) ----------------------------------------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(arr, seed) {
  const r = rng(seed);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Take 2-3 minutes of ads from the cursor of a shuffled, cycling pool.
function makeBreak(order, state) {
  const picked = [];
  let total = 0;
  let scanned = 0;
  while (total < BREAK_MIN && scanned < order.length * 2) {
    const ad = order[state.cursor % order.length];
    state.cursor++;
    scanned++;
    if (ad.duration > BREAK_MAX - total) continue;
    picked.push(ad);
    total += ad.duration;
  }
  return picked;
}

const toPublic = (it, duration) => ({
  id: it.id,
  file: it.file,
  title: it.title,
  year: it.year,
  duration,
  archiveUrl: it.archiveUrl || `https://archive.org/details/${it.id}`,
  genre: it.genre,
  era: it.era,
});

// ---- main -------------------------------------------------------------------
const allItems = [...curated.flatMap((c) => c.items), ...adPool.items];
console.log(`probing ${allItems.length} items...`);
const probed = await probeAll(allItems);
const get = (it) => probed.get(`${it.id}/${it.file}`);

const adsOk = adPool.items.filter((it) => get(it).ok).map((it) => toPublic(it, get(it).duration));
for (const it of adPool.items) if (!get(it).ok) console.warn(`WARN skipping ad ${it.id}: ${get(it).error}`);
console.log(`ad pool: ${adsOk.length} usable ads`);

const channels = [];
for (const ch of [...curated].sort((a, b) => a.number - b.number)) {
  const items = [];
  for (const it of ch.items) {
    const r = get(it);
    if (!r.ok) {
      console.warn(`WARN skipping ${it.id}: ${r.error}`);
      continue;
    }
    items.push(toPublic(it, r.duration));
  }
  if (!items.length) {
    console.warn(`WARN channel ${ch.number} ${ch.name} has no playable items; omitted`);
    continue;
  }

  let out = items;
  let breaks = 0;
  if (ch.ads !== false && adsOk.length) {
    const order = shuffled(adsOk, ch.number);
    const state = { cursor: 0 };
    out = [];
    let sinceBreak = 0;
    items.forEach((it, i) => {
      out.push(it);
      sinceBreak += it.duration;
      const isLast = i === items.length - 1;
      if (sinceBreak >= BREAK_EVERY && !isLast) {
        for (const ad of makeBreak(order, state)) out.push({ ...ad, kind: 'ad' });
        breaks++;
        sinceBreak = 0;
      }
    });
  }
  channels.push({ number: ch.number, name: ch.name, type: 'archive', items: out });
  const prog = items.reduce((s, i) => s + i.duration, 0);
  const total = out.reduce((s, i) => s + i.duration, 0);
  console.log(
    `CH ${ch.number} ${ch.name}: ${items.length} items, ${(prog / 60).toFixed(1)} min programme` +
      (breaks ? `, ${breaks} ad breaks, ${(total / 60).toFixed(1)} min with ads` : ', no ads'),
  );
}

writeFileSync(
  join(root, 'content', 'channels.generated.json'),
  JSON.stringify({ epoch: '2026-01-01T00:00:00Z', channels }, null, 2) + '\n',
);
console.log('wrote content/channels.generated.json');
