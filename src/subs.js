// Embedded subtitles: when an item says `subs: "embedded"`, switch on the first subtitle text track the browser exposes.
export function enableSubs(video, item) {
  if (!item || item.subs !== "embedded" || !video.textTracks) return;
  const pick = () => {
    const tracks = [...video.textTracks];
    const first = tracks.find((t) => t.kind === "subtitles" || t.kind === "captions") || tracks[0];
    tracks.forEach((t) => { t.mode = t === first ? "showing" : "disabled"; });
  };
  pick();
  // Some browsers add the tracks a moment after metadata.
  video.textTracks.onaddtrack = pick;
}
export function clearSubs(video) { if (video.textTracks) video.textTracks.onaddtrack = null; }
