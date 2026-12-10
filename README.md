# telly

A retro British telly in the browser. Old public information and Crown films play on a fixed schedule inside a drawn 1970s TV set, with static between channels. The live UK channels on the dial are links to the broadcasters' own sites.

## How it works

- No video is hosted here. One `<video>` element plays files straight from `https://archive.org/download/<identifier>/<file>`.
- Each archive channel is a loop of its items plus a 4 second ident card after each. With the loop length `L` in seconds, the position now is `((now - epoch) / 1000) mod L`. Every viewer computes the same answer, so everyone sees the same moment with no server. The maths lives in `src/schedule.js`.
- If a video errors or stalls for 8 seconds, a "technical difficulties" card shows until that item's slot ends. After 3 failures in a row a test pattern shows and the channel retries every 60 seconds.
- Live channels are plain links. Nothing from a broadcaster is fetched or embedded.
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

The code is MIT (see `LICENSE`). The films belong to their owners.
