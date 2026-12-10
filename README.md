# telly

A retro British telly in the browser. Old public information and Crown films play on a fixed schedule inside a drawn 1970s TV set, with static between channels.

## How it works

- No video is hosted here. One `<video>` element plays files straight from `https://archive.org/download/<identifier>/<file>`.
- Twelve channels. Each has dayparts (in `public/channels.json`, defined in `scripts/build-channels.mjs`). The broadcast day runs 06:00 to 06:00 Europe/London. For a channel and date the running order is built from the dayparts' pools with a seeded shuffle (seed = channel + date), so every viewer computes the same day with no server. An item may overrun its daypart by up to 50% of its length; short gaps get fillers or a "programmes will continue shortly" card. A 4 s drawn ident card precedes each programme; ad-flagged dayparts get a 2-3 minute break about every 15 minutes at programme boundaries. The maths lives in `src/day.js` (`src/schedule.js` keeps only `videoUrl` in use).
- Watershed: items rated 15 or 18 only start between 21:00 and 05:30, after a 5 s announcer card and with a corner badge. TELLY ONE and TELLY TWO close down 00:30-06:00 (own test card, quiet tone, respects mute).
- Every item has a unique `uid`; tape deep links are `/?tape=<uid>` (old Archive-id links still work).
- Remote: digits 1-9 and 0. The first digit tunes at once; a second within 1.5 s retunes ("1-" shows on the OSD).
- If a video errors or stalls for 8 seconds, a "technical difficulties" card shows until that item's slot ends. After 3 failures in a row a test pattern shows and the channel retries every 60 seconds.
- Items marked `"kind": "ad"` show as an advertisement break in the Now line and as one "Advertisements" row in the guide.
- Teletext overlay (T, G, V keys; TEXT, GUIDE, AV buttons): P100 index, P101-P112 a guide page per channel with today's real times, P150 ON TAPE (the VHS shelf), P199 About and takedown. All times come from the same schedule maths.
- AV mode plays a tape from 0:00 with a blue VCR display. Deep link: `/?tape=<archive identifier>` (the TV loads off, press power to play it).
- No cookies, accounts or backend. Anonymous, cookieless visit counts via Cloudflare Web Analytics.

All data is `public/channels.json` (format in `SPEC.md`).

## Develop

```
npm install
npm run dev        # local server
npm run build      # output in dist/
npm run preview    # serve dist/
node --test        # schedule tests
```

## Update the channel list

```
node scripts/build-channels.mjs           # merges curated.json + adbreaks.json + r2/curated.r2.json
node scripts/build-channels.mjs --probe   # also re-ffprobe every item (slow)
```

This writes `public/channels.json`. Items that already have a duration are not re-probed. Only H.264 MP4 files are used.

## Deploy

```
npm run build
firebase deploy --only hosting
```

`firebase.json` serves `dist/` with a single-page rewrite, long caching for hashed assets and no caching for `index.html` and `channels.json`.

## Takedown

To have a title removed from the schedule, email dunwannagrowup@protonmail.com (set in `src/config.js`) and remove the entry from `public/channels.json`. To have a film removed from the Internet Archive itself, see https://help.archive.org.

## Licence

The code is MIT (see `LICENSE`). The films remain their owners' copyright. The Jost font in `public/fonts/` is self-hosted under the SIL Open Font License (`public/fonts/Jost-OFL.txt`).
