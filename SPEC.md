# telly: original spec (v1)

> Historical. The live link-out channels described here were removed; everything now plays from the Internet Archive. See README.md for the current design.

A UK retro analog-TV channel flipper. Old British public-information and Crown films play on a fixed schedule from the Internet Archive, inside a drawn TV set with CRT effects. Live UK channels sit on the dial as hand-offs to the broadcasters' own sites.

## Hard rules

- **No video is hosted here.** A single `<video>` element plays files directly from `https://archive.org/download/<identifier>/<file>`. Never proxy, re-host or download video into the repo.
- **Never set `crossorigin` on the video**, never route video audio through WebAudio, never draw video into canvas (archive.org data nodes don't send CORS headers; the media would go silent or taint).
- **No YouTube, no iframes, no third-party embeds** in v1.
- **No broadcaster logos, no BBC Test Card F**, no copied assets from other sites. Channel names are plain text. All art (TV set, static, test card) is drawn by our own code/CSS/SVG.
- **No cookies (anonymous Cloudflare Web Analytics added later), no ads, no accounts, no backend.** Static site on Firebase Hosting (Spark plan).
- Live channels are plain `<a href target="_blank" rel="noopener">` links. Never fetch, frame or extract broadcaster streams.

## Stack

Vanilla JS + Vite. `public/channels.json` is the only data. Output to `dist/` for Firebase Hosting.

## Data: channels.json

```json
{
  "epoch": "2026-01-01T00:00:00Z",
  "channels": [
    { "number": 1, "name": "PUBLIC INFORMATION", "type": "archive",
      "items": [
        { "id": "archive-identifier", "file": "name.ia.mp4", "title": "Charley Says: Falling in the Water",
          "year": 1973, "duration": 41.2, "archiveUrl": "https://archive.org/details/archive-identifier" }
      ] }
  ]
}
```

`duration` is seconds, measured with ffprobe at build time. Only H.264 MP4 derivatives.

## Schedule (sync with no server)

- Each archive channel is a loop: items in order, plus a 4 s ident card between items. Loop length L = sum(durations + gaps).
- Position at time t: `p = ((t - epoch) / 1000) mod L`. Find the item and offset. Everyone sees the same moment.
- On tune-in: set `src`, wait for `loadedmetadata`, seek to offset, play. If under 10 s of the item remains, show the ident card and start the next item at its slot.
- The schedule is the authority. If the video errors or makes no progress for 8 s, show a filler card ("TECHNICAL DIFFICULTIES") until that item's slot ends, then continue with the next item. After 3 consecutive failures, show the own-drawn test card and retry every 60 s.
- Recompute position on `visibilitychange` (tab back in focus) and on each item end.
- Preload the next item's metadata only (a `fetch` HEAD is fine, or nothing). Reuse the one `<video>` element.

## Power and sound (iOS rules)

- Page loads with the TV **off** (dark screen, faint reflection, "PRESS POWER"). One tap/click on Power, or a key press, turns it on: plays a short CRT power-on animation, starts the video with sound in that same user gesture, and creates the AudioContext for static noise in that gesture.
- `<video playsinline>` always. Mute button toggles `video.muted` and the static noise gain.
- If `play()` rejects (Low Power Mode etc.), show "TAP TO PLAY" on the screen; tap retries.

## Look

- TV set: CSS/SVG cabinet (wood or beige plastic, dial knobs, speaker grille) around a **4:3 screen**. On phone the screen is 358x268 at a 390-wide viewport.
- On the screen, layered `pointer-events:none` divs over the video: scanlines (repeating-linear-gradient), vignette (inset box-shadow / radial gradient), subtle grain (small canvas noise texture, animated, low opacity), slight rounded corners, faint glass glare. No `mix-blend-mode` over the video.
- Channel change: 300-600 ms of static (small canvas, drawn random noise scaled up with `image-rendering: pixelated`) with a white-noise burst from WebAudio, then picture. Brief vertical-roll on the incoming picture is a nice touch if cheap.
- OSD: green or white blocky "CH 5" top-left for 3 s after a change, plus the channel name. Font: a monospace/system stack or a self-hosted open-licence pixel font (check licence, commit the licence file).
- Under the screen: "Now: <title> (<year>)" and "via archive.org" linking to `archiveUrl`.
- Live channel state: static plays, then a card on screen: channel name, the `note`, and a button "Watch on <service> ->". Link opens in a new tab.

## Controls

- Keyboard: ArrowUp/ArrowRight = next channel, ArrowDown/ArrowLeft = previous, digit = tune directly (≤ 9 channels), P or Space = power, M = mute.
- On-screen remote: CH-, POWER, CH+, digit buttons 1..N.
- Phone: horizontal swipe on the screen changes channel (40 px threshold, ignore swipes starting within 20 px of the screen edge), `touch-action: none` on the screen only.
- Layout uses `100dvh`. In phone landscape, hide the remote and let the TV fill the height.

## Pages

- `/` the TV.
- `/about` (or a modal): what it is; "videos belong to whoever made them and play from the Internet Archive"; not affiliated with the Internet Archive, the BBC or any broadcaster; no cookies, no tracking; takedown: email dunwannagrowup@protonmail.com (TAKEDOWN_EMAIL in src/config.js) to have a title removed from the schedule, and for removal from the Archive itself see https://help.archive.org; source code link.

## Wireframes

Desktop
```
+----------------------------------------------------------------+
|  TELLY                                          [About] [Mute] |
|      +--------------------------------------+   +----------+   |
|      | .--------------------------.         |   | [CH +]   |   |
|      | | CH 5  PUBLIC INFORMATION |    ()   |   | [PWR]    |   |
|      | |      4:3 video           |    ()   |   | [CH -]   |   |
|      | |                          |   :::   |   | 1 2 3    |   |
|      | '--------------------------'         |   | 4 5 6 7  |   |
|      +--------------------------------------+   +----------+   |
|        Now: "Charley Says" (1973) · via archive.org            |
+----------------------------------------------------------------+
```
Phone (390x844)
```
+--------------------------+
| TELLY         [i]  [mute]|
| +----------------------+ |
| | CH 5  PUBLIC INFO    | |
| |   4:3 video 358x268  | |
| +----------------------+ |
|  Now: Charley Says (1973)|
|  via archive.org         |
|  [ CH - ] [PWR] [ CH + ] |
|   1  2  3  4  5  6  7    |
+--------------------------+
```

## Out of scope v1

TV guide, comments, accounts, Chromecast, YouTube, WebGL shader, custom domain.
