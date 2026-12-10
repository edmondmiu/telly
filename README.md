# telly

A retro British telly in the browser. Old public information and Crown films play on a fixed schedule inside a drawn 1970s TV set, with static between channels.

## How it works

- No video is hosted here. One `<video>` element plays files straight from `https://archive.org/download/<identifier>/<file>`.
- Each archive channel is a loop of its items plus a 4 second ident card after each. With the loop length `L` in seconds, the position now is `((now - epoch) / 1000) mod L`. Every viewer computes the same answer, so everyone sees the same moment with no server. The maths lives in `src/schedule.js`.
- If a video errors or stalls for 8 seconds, a "technical difficulties" card shows until that item's slot ends. After 3 failures in a row a test pattern shows and the channel retries every 60 seconds.
- Items marked `"kind": "ad"` show as an advertisement break in the Now line and as one "Advertisements" row in the guide.
- Teletext overlay (T, G, V keys; TEXT, GUIDE, AV buttons): P100 index, P101-P105 a guide page per channel, P150 ON TAPE (the VHS shelf), P199 About and takedown. All times come from the same schedule maths.
- AV mode plays a tape from 0:00 with a blue VCR display. Deep link: `/?tape=<archive identifier>` (the TV loads off, press power to play it).
- No cookies, analytics, accounts or backend.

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
node scripts/build-channels.mjs
cp content/channels.generated.json public/channels.json
```

Durations are measured with ffprobe at build time. Only H.264 MP4 files are used.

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
