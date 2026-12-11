#!/usr/bin/env node
// Build public/channels.json (and content/channels.generated.json) from
//   content/curated.json (Release 1), content/adbreaks.json, content/r2/curated.r2.json (Release 2).
// Usage: node scripts/build-channels.mjs [--probe]
//   --probe  ffprobe every item (slow). Without it only items with no duration are probed.
// Requires ffprobe on PATH only when probing. No dependencies. Node 22.
//
// Output shape (see README):
//   { epoch, pools: {name: [uid]}, ads: [item], channels: [{number, name, type, takedown?, dayparts, items}] }
//   Every item has a stable unique `uid`. Daypart pools and tape deep links use uid.
//
// Rights gate (exit 1 on any failure):
//   - every item needs rights_basis and rights_evidence
//   - "crown-expired" and "ogl" are allowed everywhere
//   - "takedown" is allowed only inside a source channel flagged "takedown": true
//     (and in adbreaks.json, which must itself carry "takedown": true)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fourDayparts } from './four-dayparts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONCURRENCY = 8;
const PROBE_ALL = process.argv.includes('--probe');
const load = (file) => JSON.parse(readFileSync(join(root, 'content', file), 'utf8'));

const r1 = load('curated.json');
const adPool = load('adbreaks.json');
const r2 = load('r2/curated.r2.json');
// Release 3 (optional): same shape as R2 ({channels:[{name, items}], alsoOn?, alsoOnOne?: [uid|id]}), routed to dial entries by channel name.
const r3 = existsSync(join(root, 'content', 'r3', 'curated.r3.json')) ? load('r3/curated.r3.json') : { channels: [] };

// ---- final dial: new channel number -> sources (R1 by number, R2 by name) -----
const DIAL = [
  { number: 1, name: 'TELLY ONE', r2: ['TELLY ONE'] },
  { number: 2, name: 'TELLY TWO', r2: ['TELLY TWO'] },
  { number: 3, name: 'TELLY THREE', r2: ['TELLY THREE'] },
  { number: 4, name: 'TELLY FOUR', r2: ['TELLY FOUR'] },
  { number: 5, name: 'AFTER SCHOOL', r1: [5], r2: ['AFTER SCHOOL'] },
  { number: 6, name: 'GAME SHOWS', r2: ['GAME SHOWS'] },
  { number: 7, name: 'COMEDY', r2: ['COMEDY'] },
  { number: 8, name: 'SCI-FI & CULT', r2: ['SCI-FI & CULT'] },
  { number: 9, name: 'DOCUMENTARY', r2: ['DOCUMENTARY'] },
  { number: 10, name: 'PUBLIC INFORMATION', r1: [1] },
  { number: 11, name: 'WARTIME', r1: [2, 3] },
  { number: 12, name: 'VINTAGE TELLY', r1: [4] },
];

// ---- rights gate --------------------------------------------------------------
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

// Gather source items per dial entry, remembering each item's source (for the rights check).
const gathered = DIAL.map((d) => {
  const items = [];
  let takedown = false;
  for (const n of d.r1 || []) {
    const src = r1.find((c) => c.number === n);
    if (!src) { errors.push(`R1 channel ${n} missing`); continue; }
    if (src.takedown) takedown = true;
    for (const it of src.items) { checkItem(`r1:${src.name}`, it, src.takedown === true); items.push({ ...it, _src: `r1:${src.name}` }); }
  }
  for (const src of r3.channels.filter((c) => c.name === d.name)) {
    if (src.takedown) takedown = true;
    for (const it of src.items) { checkItem(`r3:${src.name}`, it, src.takedown === true); items.push({ ...it, _src: `r3:${src.name}` }); }
  }
  for (const nm of d.r2 || []) {
    const src = r2.channels.find((c) => c.name === nm);
    if (!src) { errors.push(`R2 channel ${nm} missing`); continue; }
    if (src.takedown) takedown = true;
    for (const it of src.items) { checkItem(`r2:${src.name}`, it, src.takedown === true); items.push({ ...it, _src: `r2:${src.name}` }); }
  }
  return { ...d, takedown, items };
});
for (const c of r3.channels) if (!DIAL.some((d) => d.name === c.name)) errors.push(`R3 channel "${c.name}" matches no dial entry`);
for (const it of adPool.items) checkItem('adbreaks', it, adPool.takedown === true);
if (errors.length) {
  console.error('RIGHTS CHECK FAILED:\n  ' + errors.join('\n  '));
  process.exit(1);
}

// ---- file names ----------------------------------------------------------------
// Some curated files carry URL-encoded names ("A%20B.mp4"); the player encodes names itself, so store them decoded.
const decodeFile = (it) => (/%[0-9A-Fa-f]{2}/.test(it.file) ? { ...it, file: decodeURIComponent(it.file) } : it);
for (const g of gathered) g.items = g.items.map(decodeFile);
adPool.items = adPool.items.map(decodeFile);

// ---- stable uids ---------------------------------------------------------------
// existing uid, else id, else id + "/" + file (when an id is shared by several files).
const idCount = new Map();
for (const it of [...gathered.flatMap((g) => g.items), ...adPool.items]) idCount.set(it.id, (idCount.get(it.id) || 0) + 1);
const uidOf = (it) => it.uid || (idCount.get(it.id) === 1 ? it.id : `${it.id}/${it.file}`);

// Dedupe by uid (first wins; R1 items come before R2 in a merged channel).
const seenUid = new Map();
let dupes = 0;
function dedupe(items, where) {
  const out = [];
  for (const it of items) {
    const uid = uidOf(it);
    if (seenUid.has(uid)) { dupes++; console.warn(`dedupe: ${uid} (${where}) already in ${seenUid.get(uid)}`); continue; }
    seenUid.set(uid, where);
    out.push({ ...it, uid });
  }
  return out;
}
for (const g of gathered) g.items = dedupe(g.items, g.name);
const ads = dedupe(adPool.items, 'ads');

// ---- ffprobe (only when needed) -----------------------------------------------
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

// ---- probe -------------------------------------------------------------------
const everything = [...gathered.flatMap((g) => g.items), ...ads];
const toProbe = everything.filter((it) => PROBE_ALL || !(it.duration > 0));
console.log(`${everything.length} items; probing ${toProbe.length}${PROBE_ALL ? ' (--probe)' : ''}`);
const probed = toProbe.length ? await probeAll(toProbe) : new Map();
function durationOf(it) {
  const r = probed.get(`${it.id}/${it.file}`);
  if (r) return r.ok ? r.duration : null;
  return it.duration > 0 ? it.duration : null;
}

// ---- advisory ------------------------------------------------------------------
// "crime drama: violence and strong language" -> "violence and strong language"
const cleanReason = (r) => String(r || 'material some viewers may find unsuitable').replace(/^[^:]*:\s*/, '').trim();

const toPublic = (it, duration) => {
  const o = {
    uid: it.uid, id: it.id, file: it.file, title: it.title, year: it.year, duration,
    archiveUrl: it.archiveUrl || `https://archive.org/details/${it.id}`,
    genre: it.genre, era: it.era,
  };
  if (it.kind) o.kind = it.kind;
  // Episode fields come from the content; when absent, derive them from a "Series: S2E3 Title" title.
  let { series, season, episode } = it;
  if (!series) {
    const m = /^(.+?):\s*S(\d+)\s*E(\d+)\s*[:\-]?\s*(.*)$/.exec(String(it.title));
    if (m) { series = m[1]; season = +m[2]; episode = +m[3]; if (m[4]) o.title = m[4]; }
  }
  if (series && episode != null) { o.series = series; o.season = season ?? null; o.episode = episode; } // never invent a season
  if (it.subs) o.subs = it.subs;
  const rating = it.advisory && it.advisory.rating;
  if (rating === 'PG' || rating === '15' || rating === '18') o.advisory = { rating, reason: cleanReason(it.advisory.reason) };
  return o;
};

const adsOk = [];
for (const it of ads) {
  const d = durationOf(it);
  if (d == null) { console.warn(`WARN skipping ad ${it.uid}`); continue; }
  adsOk.push({ ...toPublic(it, d), kind: 'ad' });
}

const channels = [];
const byNumber = new Map();
for (const g of gathered) {
  const items = [];
  for (const it of g.items) {
    const d = durationOf(it);
    if (d == null) { console.warn(`WARN skipping ${it.uid}`); continue; }
    items.push(toPublic(it, d));
  }
  const ch = { number: g.number, name: g.name, type: 'archive', items };
  if (g.takedown) ch.takedown = true;
  channels.push(ch);
  byNumber.set(g.number, ch);
}

// ---- pools ---------------------------------------------------------------------
const P = {};
const sel = (n, pred = () => true) => byNumber.get(n).items.filter(pred).map((i) => i.uid);
const rated = (i) => !!i.advisory && i.advisory.rating !== 'PG'; // PG is not watershed-restricted
const isGenre = (...g) => (i) => g.includes(i.genre);
const kidsGenre = (i) => /^(children's|pre-school|kids-programme|schools)/.test(i.genre) || i.genre === 'kids-programme';
const alsoOnOne = new Set(r3.alsoOnOne || []);
const alsoOnFour = new Set(r3.alsoOnFour || []);
const fridayNight = new Set(r3.fridayNight || []);
const lateFilm = new Set(r3.lateFilm || []);
const fromList = (set) => [...new Set(channels.flatMap((c) => c.items).filter((i) => set.has(i.uid) || set.has(i.id)).map((i) => i.uid))];
const alsoOnGame = new Set((r2.alsoOn && r2.alsoOn['TELLY THREE']) || []);

P['one-sitcom'] = sel(1, (i) => i.genre === 'sitcom' && i.duration >= 2400);
P['one-short'] = sel(1, (i) => i.genre === 'sitcom' && i.duration < 2400);
P['one-soap'] = sel(1, isGenre('soap'));
P['one-drama'] = sel(1, isGenre('period drama', 'medical drama'));
P['two-docs'] = sel(2);
P['three-clean'] = sel(3, (i) => !rated(i));
P['three-minder'] = sel(3, rated);
P['four-clean'] = sel(4, (i) => !rated(i));
P['four-all'] = sel(4);
P['kids'] = sel(5, (i) => kidsGenre(i) && i.genre !== 'pre-school');
P['kids-pre'] = sel(5, isGenre('pre-school'));
P['kids-fill'] = sel(5, (i) => ['pif', 'kids-link', 'ident'].includes(i.genre));
P['kids-all'] = sel(5);
P['one-family'] = [...new Set(channels.flatMap((c) => c.items).filter((i) => alsoOnOne.has(i.uid) || alsoOnOne.has(i.id)).map((i) => i.uid))];
P['four-extra'] = [...new Set(channels.flatMap((c) => c.items).filter((i) => alsoOnFour.has(i.uid) || alsoOnFour.has(i.id)).map((i) => i.uid))];
P['four-friday'] = fromList(fridayNight);
P['four-latefilm'] = fromList(lateFilm);
P['game'] = sel(6);
P['game-on-three'] = sel(6, (i) => alsoOnGame.has(i.id));
P['comedy'] = sel(7, (i) => !rated(i));
P['comedy-all'] = sel(7);
P['scifi'] = sel(8);
P['scifi-clean'] = sel(8, (i) => !rated(i));
P['docs'] = sel(9);
P['pif'] = sel(10);
P['wartime'] = sel(11, isGenre('wartime'));
P['crown'] = sel(11, isGenre('crown-doc'));
P['vintage'] = sel(12);
P['ads'] = adsOk.map((a) => a.uid);
// Ads are not part of any channel's `items`; keep them out of the item tapes but addressable by uid.

// ---- dayparts ------------------------------------------------------------------
const ALL = undefined;
const WK = [1, 2, 3, 4, 5]; // Mon-Fri
const dp = (name, start, end, pools, extra = {}) => ({ name, start, end, ...(extra.days ? { days: extra.days } : {}), pools, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'days')) });
const closedown = (days) => ({ name: 'closedown', start: '00:30', end: '06:00', ...(days ? { days } : {}), pools: [], closedown: true });
const oneDay = (pools, extra = {}) => [dp('all day', '06:00', '06:00', pools, extra)];

// ---- broadcast hours -----------------------------------------------------------
// Thin channels are off air outside these hours (an OFF AIR card, quiet). Tune freely.
// hours = min(24, max(configured, computed from the pool)): once a channel holds WIDEN_AT_HOURS of
// content the hours widen by themselves (computed = half the pool's hours), starting at the same time.
const WIDEN_AT_HOURS = 40;
const BROADCAST = {
  7: { from: '18:00', hours: 8 },   // COMEDY 18:00-02:00
  8: { from: '17:00', hours: 8 },   // SCI-FI & CULT 17:00-01:00
  9: { from: '09:00', hours: 14 },  // DOCUMENTARY 09:00-23:00
  10: { from: '10:00', hours: 8 },  // PUBLIC INFORMATION 10:00-18:00
  11: { from: '19:00', hours: 4 },  // WARTIME 19:00-23:00
  12: { from: '18:00', hours: 6 },  // VINTAGE TELLY 18:00-24:00
};
const hhmm = (min) => { const m = ((min % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const poolHoursOf = (n) => byNumber.get(n).items.reduce((t, i) => t + i.duration, 0) / 3600;
const hoursFor = (n) => {
  const b = BROADCAST[n];
  const computed = poolHoursOf(n) >= WIDEN_AT_HOURS ? Math.ceil(poolHoursOf(n) / 2) : 0;
  return Math.min(24, Math.max(b.hours, computed));
};
/** One programming block inside the channel's hours, off-air cards (with the resume time) around it. */
function onAir(n, pools, extra = {}) {
  const from = BROADCAST[n].from, hours = hoursFor(n);
  const [h, m] = from.split(':').map(Number);
  const s = (((h * 60 + m - 360) % 1440) + 1440) % 1440; // minutes after 06:00
  if (hours >= 24) return oneDay(pools, extra);
  const e = s + hours * 60;
  const parts = [];
  if (s > 0) parts.push({ name: 'off air', start: '06:00', end: from, pools: [], offair: true, resume: from });
  parts.push(dp('on air', from, e >= 1440 ? '06:00' : hhmm(e + 360), pools, extra));
  if (e < 1440) parts.push({ name: 'off air', start: hhmm(e + 360), end: '06:00', pools: [], offair: true, resume: from });
  return parts;
}

// ---- strands ---------------------------------------------------------------------
// Fixed-time series slots: {series, time, days (0 = Sunday), offset?}. Episode = the Nth broadcast since the epoch
// (matching weekdays only) in (season, episode) order. A strand with fewer than 3 episodes is dropped from the output.
const WKD = [1, 2, 3, 4, 5];
const STRANDS = {
  1: [
    { series: 'Grange Hill', time: '16:30', days: WKD, offset: 4 },
    { series: "Diff'rent Strokes", time: '17:30', days: WKD },
    { series: 'Full House', time: '18:00', days: WKD },
    { series: 'Family Ties', time: '18:30', days: WKD },
    { series: 'Keeping Up Appearances', time: '19:00', days: [1, 3] },
    { series: 'One Foot in the Grave', time: '19:00', days: [2, 4] },
    { series: 'Steptoe and Son', time: '19:00', days: [5] },
    { series: 'Casualty', time: '20:00', days: [6] },
  ],
  2: [{ series: 'Star Trek: The Next Generation', time: '18:00', days: [3] }],
  3: [
    { series: 'Minder', time: '21:00', days: WKD },
    { series: 'Flambards', time: '19:00', days: [0] },
    { series: 'Jeeves and Wooster', time: '20:00', days: [6] },
  ],
  4: [
    { series: 'The Young Ones', time: '22:00', days: [2, 4] }, // ~35 min, ends about 22:35
    { series: 'Married... with Children', time: '22:45', days: WKD },
  ],
  5: [{ series: 'Grange Hill', time: '16:30', days: WKD }],
  8: [
    { series: 'Star Trek: The Next Generation', time: '18:00', days: WKD },
    { series: 'The Avengers', time: '19:00', days: [1, 3, 5] },
    { series: 'Space: 1999', time: '19:00', days: [2, 4] },
    { series: 'Red Dwarf', time: '21:00', days: [6] },
  ],
};

const DAYPARTS = {
  1: [
    dp('breakfast', '06:00', '09:00', ['one-short', 'kids-pre'], { days: [0, 1, 2, 3, 4, 5], fillers: 'pif' }),
    dp('breakfast', '06:00', '07:00', ['one-short', 'kids-pre'], { days: [6], fillers: 'pif' }),
    dp("saturday children's", '07:00', '12:00', ['kids', 'kids-pre'], { days: [6], fillers: 'pif' }),
    // overrun 0.1: weekday children's starts close to 15:30 even after a two-hour sitcom.
    dp('daytime', '09:00', '15:30', ['one-sitcom', 'one-drama', 'one-short'], { days: [0, ...WK], fillers: 'pif', overrun: 0.1 }),
    dp('daytime', '12:00', '17:30', ['one-sitcom', 'one-drama', 'one-short'], { days: [6], fillers: 'pif' }),
    dp("children's", '15:30', '17:30', ['kids'], { days: WK, fillers: 'pif' }),
    dp('daytime', '15:30', '17:30', ['one-sitcom', 'one-drama'], { days: [0], fillers: 'pif' }),
    dp('evening', '17:30', '21:00', ['one-soap', 'one-family', 'one-sitcom', 'one-drama'], { fillers: 'pif' }),
    dp('late', '21:00', '00:30', ['one-sitcom', 'one-drama', 'one-soap', 'three-minder'], { fillers: 'pif' }),
    closedown(),
  ],
  2: [
    dp('daytime', '06:00', '18:00', ['two-docs', 'crown', 'docs', 'wartime'], { fillers: 'pif' }),
    dp('evening', '18:00', '21:00', ['two-docs', 'docs', 'scifi'], { fillers: 'pif' }),
    dp('late', '21:00', '00:30', ['scifi', 'two-docs', 'docs'], { fillers: 'pif' }),
    closedown(),
  ],
  3: [
    dp('daytime', '06:00', '17:30', ['game-on-three', 'three-clean'], { ads: true, fillers: 'pif' }),
    dp('evening', '17:30', '21:00', ['three-clean', 'game-on-three'], { ads: true, fillers: 'pif' }),
    dp('night', '21:00', '06:00', ['three-minder', 'three-clean'], { ads: true, fillers: 'pif' }),
  ],
  4: fourDayparts({ friday: P['four-friday'].length > 0, lateFilm: P['four-latefilm'].length > 0 }),
  5: oneDay(['kids', 'kids-pre', 'kids-fill'], { fillers: 'kids-fill' }),
  6: oneDay(['game'], { ads: true, fillers: 'pif' }),
  7: onAir(7, ['comedy-all'], { ads: true, fillers: 'pif' }),
  8: onAir(8, ['scifi'], { ads: true, fillers: 'pif' }),
  9: onAir(9, ['docs'], { fillers: 'pif' }),
  10: onAir(10, ['pif'], { fillers: 'pif' }),
  11: onAir(11, ['wartime', 'crown'], { fillers: 'pif' }),
  12: onAir(12, ['vintage'], { ads: true }),
};
for (const ch of channels) ch.dayparts = DAYPARTS[ch.number];
for (const ch of channels) {
  const kept = [];
  for (const st of STRANDS[ch.number] || []) {
    const n = channels.flatMap((c) => c.items).filter((i) => i.series === st.series && i.episode != null).length;
    if (n < 3) { console.warn(`strand skipped (${n} episodes): ${st.series} on ch${ch.number}`); continue; }
    kept.push(st);
  }
  if (kept.length) ch.strands = kept;
  if (BROADCAST[ch.number]) ch.hours = { from: BROADCAST[ch.number].from, hours: hoursFor(ch.number) };
}

// ---- sanity: pool uids exist, every channel is non-empty, dayparts cover the day ----
const OPTIONAL_POOLS = new Set(['one-family', 'four-extra', 'four-friday', 'four-latefilm']); // fed by later content releases
const known = new Set([...channels.flatMap((c) => c.items.map((i) => i.uid)), ...adsOk.map((a) => a.uid)]);
const warn = [];
for (const [name, list] of Object.entries(P)) {
  for (const u of list) if (!known.has(u)) warn.push(`pool ${name}: unknown uid ${u}`);
  if (!list.length && !OPTIONAL_POOLS.has(name)) warn.push(`pool ${name} is empty`);
}
for (const ch of channels) {
  for (const d of ch.dayparts) for (const pn of [...d.pools, ...(d.fillers ? [d.fillers] : [])]) if (!P[pn]) warn.push(`ch${ch.number} ${d.name}: unknown pool ${pn}`);
  if (!ch.items.length) warn.push(`channel ${ch.number} has no items`);
}
if (warn.length) { console.error('POOL CHECK FAILED:\n  ' + warn.join('\n  ')); process.exit(1); }

// Picture shape (content/aspect.json from a one-off ffprobe/cropdetect pass): true widescreen files letterbox.
const aspectPath = join(root, 'content', 'aspect.json');
if (existsSync(aspectPath)) {
  const aspect = JSON.parse(readFileSync(aspectPath, 'utf8'));
  for (const it of [...channels.flatMap((c) => c.items), ...adsOk]) if (aspect[it.uid]?.fit === 'contain') it.fit = 'contain';
}

const out = { epoch: '2026-01-01T00:00:00Z', pools: P, ads: adsOk, channels };
const json = JSON.stringify(out) + '\n';
writeFileSync(join(root, 'content', 'channels.generated.json'), json);
writeFileSync(join(root, 'public', 'channels.json'), json);

for (const ch of channels) {
  const mins = ch.items.reduce((s, i) => s + i.duration, 0) / 60;
  console.log(`CH ${ch.number} ${ch.name}: ${ch.items.length} items, ${(mins / 60).toFixed(1)} h, ${ch.items.filter((i) => i.advisory).length} rated`);
}
console.log(`ads: ${adsOk.length}; dupes dropped: ${dupes}`);
console.log('pools: ' + Object.entries(P).map(([k, v]) => `${k}=${v.length}`).join(' '));
console.log('wrote public/channels.json and content/channels.generated.json');
