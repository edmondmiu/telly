import "./style.css";
import { buildUI, tickOffair } from "./ui.js";
import { createEffects } from "./effects.js";
import { createPlayer } from "./player.js";
import { createTeletext } from "./teletext.js";
import { createAV } from "./av.js";
import { createSettings } from "./settings.js";
import { parseTapeParam, buildShelf, findTape } from "./tapes.js";
import { prepare, displayTitle, locate, skipsItem, createDigitEntry, DIGIT_WINDOW_MS } from "./day.js";

async function boot() {
  const root = document.getElementById("app");
  let data;
  try {
    data = await (await fetch("/channels.json", { cache: "no-cache" })).json();
  } catch {
    root.textContent = "Could not load the channel list.";
    return;
  }
  const channels = data.channels;
  const ads = data.ads || [];
  const schedule = prepare(data);
  const ui = buildUI(root, channels);
  const fx = createEffects({ staticCanvas: ui.staticCanvas, grain: ui.grain });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let on = false, muted = false, index = Math.max(0, channels.findIndex((c) => c.type === "archive")), osdTimer = 0, change = 0;
  let pendingTape = null; // from a ?tape= deep link, played at power-on

  const player = createPlayer({
    video: ui.video, card: ui.card, tap: ui.tap, schedule, onNow: showNow,
    onBadge: (r) => { ui.badge.hidden = !r; ui.badge.textContent = r || ""; ui.badge.className = "badge" + (r ? ` r${r}` : ""); },
    onTone: (on) => fx.setTone(on),
    getAdvisory: () => settings.get("advisory"),
    onCut: () => fx.staticBurst(450),
  });
  const av = createAV({ video: ui.video, card: ui.card, tap: ui.tap, screen: ui.screen, vcr: ui.vcr, vcrState: ui.vcrState, vcrCount: ui.vcrCount, onNow: showNow });
  // Tuning: static covers the screen from the moment a film starts loading until its picture arrives.
  const v = ui.video;
  const hasSrc = () => !!v.getAttribute("src");
  const tuning = () => fx.setLoading(on && hasSrc());
  const tuned = () => fx.setLoading(false);
  ["loadstart", "waiting", "seeking", "stalled"].forEach((e) => v.addEventListener(e, () => { if (e !== "stalled" || v.readyState < 3) tuning(); }));
  ["playing", "emptied", "error"].forEach((e) => v.addEventListener(e, tuned));
  v.addEventListener("seeked", () => { if (v.readyState >= 2) tuned(); });
  v.addEventListener("canplay", () => { if (v.paused) tuned(); });
  const settings = createSettings();
  // A change of advisory only matters when the item on now flips between shown and skipped.
  settings.onChange((k, now, was) => {
    if (k !== "advisory" || !player.channel) return;
    const { slot } = locate(schedule, player.channel, Date.now());
    const it = slot.kind === "item" && !slot.filler ? slot.item : slot.next;
    if (it && skipsItem(was, it) !== skipsItem(now, it)) player.sync();
  });
  setInterval(() => tickOffair(ui.card, Date.now()), 15000);
  const tt = createTeletext({
    settings,
    el: ui.guide, channels, shelf: buildShelf(channels, ads), schedule,
    getChannelIndex: () => index,
    onTune: (i) => direct(channels[i].number),
    onTape: (id) => { const t = findTape(channels, id, ads); if (t) playTape(t); },
  });

  function showNow({ item, tape, upcoming, trouble, text }) {
    if (text) ui.now.textContent = text;
    else if (tape) {
      const yr = tape.year ? ` (${esc(tape.year)})` : "";
      ui.now.innerHTML = `<span>Tape: &ldquo;${esc(tape.title)}&rdquo;${yr}</span> <a href="${esc(tape.archiveUrl)}" target="_blank" rel="noopener">via archive.org</a>`;
    } else if (item) {
      const yr = item.year ? ` (${esc(item.year)})` : "";
      const label = trouble ? "Technical difficulties" : upcoming ? "Next" : "Now";
      const rate = item.advisory ? ` [${esc(item.advisory.rating)}]` : "";
      const what = item.kind === "ad" ? "ADVERTISEMENT BREAK" : `&ldquo;${esc(displayTitle(item))}&rdquo;${yr}${rate}`;
      ui.now.innerHTML = `<span>${item.kind === "ad" ? "" : label + ": "}${what}</span> <a href="${esc(item.archiveUrl)}" target="_blank" rel="noopener">via archive.org</a>`;
    } else ui.now.textContent = trouble ? "No signal. Retrying every minute." : " ";
  }

  let osdRestore = 0;
  function showOsd(ch) {
    ui.osdCh.textContent = "CH " + ch.number;
    ui.osdName.textContent = ch.name;
    ui.osd.hidden = false;
    clearTimeout(osdTimer);
    clearTimeout(osdRestore);
    osdTimer = setTimeout(() => (ui.osd.hidden = true), 3000);
  }

  function setKnob() { ui.knobCh.style.setProperty("--rot", `${index * (360 / channels.length)}deg`); }

  /** Live TV: leaves AV, tunes the channel at its synced position. */
  function tuneTo(i) {
    av.exit();
    index = (i + channels.length) % channels.length;
    const ch = channels[index];
    const id = ++change;
    setKnob();
    showOsd(ch);
    ui.picture.classList.remove("roll");
    void ui.picture.offsetWidth; // restart the animation
    // Start the video straight away (we may be inside a user gesture); static covers the picture.
    player.tune(ch);
    const ms = 300 + Math.random() * 300;
    fx.staticBurst(ms).then(() => { if (id === change) ui.picture.classList.add("roll"); });
  }

  /** AV mode: play a tape from 0:00. The live player is stopped so its timers can't take over. */
  function playTape(t) {
    if (!on) powerUp(); // inside the click that picked the tape
    pendingTape = null;
    ui.offmsgText.textContent = "PRESS POWER";
    tt.close();
    player.stop();
    const id = ++change;
    ui.osd.hidden = true;
    ui.picture.classList.remove("roll");
    av.start(t, muted);
    fx.staticBurst(350).then(() => { if (id === change) ui.picture.classList.add("roll"); });
  }

  function powerUp() {
    on = true;
    fx.initAudio(); // inside the gesture
    ui.video.play().catch(() => {}); // unlock playback inside the gesture (iOS)
    ui.screen.classList.remove("off");
    ui.screen.classList.add("warm");
    document.body.classList.add("is-on");
    setTimeout(() => ui.screen.classList.remove("warm"), 900);
    fx.startGrain();
  }
  function powerOn() {
    if (pendingTape) { powerUp(); playTape(pendingTape); return; }
    powerUp();
    tuneTo(index);
  }
  function powerOff() {
    on = false;
    change++;
    av.exit();
    player.stop();
    fx.hideStatic();
    fx.stopGrain();
    ui.osd.hidden = true;
    ui.tap.hidden = true;
    ui.screen.classList.add("off");
    document.body.classList.remove("is-on");
    ui.now.innerHTML = "&nbsp;";
  }
  const power = () => (on ? powerOff() : powerOn());
  const step = (d) => (on ? tuneTo(index + d) : powerOn());
  function mute() {
    muted = !muted;
    ui.video.muted = muted;
    player.setMuted(muted);
    fx.setMuted(muted);
    ui.muteBtn.setAttribute("aria-pressed", String(muted));
    ui.knobVol.classList.toggle("muted", muted);
    ui.knobVol.setAttribute("aria-pressed", String(muted));
  }
  function direct(n) {
    const i = channels.findIndex((c) => c.number === n);
    if (i < 0) return;
    pendingTape = null; ui.offmsgText.textContent = "PRESS POWER";
    if (on) tuneTo(i); else { index = i; powerOn(); }
  }
  /** Eject: back to live TV at the synced position, with the shelf open to choose again. */
  function eject() { if (!av.active) return; tuneTo(index); tt.openTapes(); }

  ui.offmsg.onclick = ui.rPwr.onclick = ui.knobPwr.onclick = power;
  ui.rNext.onclick = ui.knobCh.onclick = () => step(1);
  ui.rPrev.onclick = () => step(-1);
  ui.muteBtn.onclick = ui.knobVol.onclick = mute;
  ui.guideBtn.onclick = ui.rGuide.onclick = tt.toggleGuide;
  ui.rText.onclick = tt.toggleText;
  ui.rAv.onclick = () => tt.openTapes();
  ui.aboutBtn.onclick = tt.openAbout;
  ui.settingsBtn.onclick = tt.openSettings;
  ui.rRew.onclick = () => av.skip(-1);
  ui.rFf.onclick = () => av.skip(1);
  ui.rPp.onclick = () => av.toggle();
  ui.rEject.onclick = eject;
  // Two-digit entry: the first digit tunes at once; a second within 1.5 s retunes. "1-" shows meanwhile.
  const entry = createDigitEntry((n) => channels.some((c) => c.number === n));
  function digit(d) {
    const r = entry.press(d, Date.now());
    if (r.tune !== null) direct(r.tune);
    else if (!on && d !== 0) powerOn();
    if (r.pending && on) {
      ui.osdCh.textContent = r.pending;
      ui.osd.hidden = false;
      clearTimeout(osdRestore);
      const ch = channels[index];
      osdRestore = setTimeout(() => { ui.osdCh.textContent = "CH " + ch.number; }, DIGIT_WINDOW_MS);
    }
  }
  ui.digitBtns.forEach((b) => (b.onclick = () => digit(Number(b.dataset.digit))));

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === "t" || k === "T") { e.preventDefault(); tt.toggleText(); return; }
    if (k === "g" || k === "G") { e.preventDefault(); tt.toggleGuide(); return; }
    if (k === "v" || k === "V") { e.preventDefault(); tt.toggleAt(150); return; }
    if (tt.isOpen()) {
      if (k === "Escape") tt.close();
      else if (k === "ArrowLeft") { e.preventDefault(); tt.step(-1); }
      else if (k === "ArrowRight") { e.preventDefault(); tt.step(1); }
      return;
    }
    if (k === " " && av.active) { e.preventDefault(); av.toggle(); return; }
    if (k === " " && e.target.closest?.("button,a")) return; // Space belongs to the focused control
    if (k === "p" || k === "P" || k === " ") { e.preventDefault(); power(); }
    else if (k === "m" || k === "M") mute();
    else if (k === "ArrowUp" || k === "ArrowRight") { e.preventDefault(); step(1); }
    else if (k === "ArrowDown" || k === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (/^[0-9]$/.test(k)) digit(Number(k));
    else if (!on && k.length === 1) powerOn();
  });

  // Swipe on the screen: 40 px threshold, ignore starts within 20 px of the edge. Off in AV mode.
  let sx = null, sy = 0;
  ui.screen.addEventListener("touchstart", (e) => {
    const t = e.touches[0], r = ui.screen.getBoundingClientRect();
    sx = t.clientX - r.left < 20 || r.right - t.clientX < 20 ? null : t.clientX;
    sy = t.clientY;
  }, { passive: true });
  ui.screen.addEventListener("touchend", (e) => {
    if (sx === null || !on || av.active) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    sx = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Deep link: ?tape=<id> lands on a TV that is off, with the title on the glass.
  const wanted = parseTapeParam(location.search);
  if (wanted) {
    const t = findTape(channels, wanted, ads);
    if (t) {
      pendingTape = t;
      ui.offmsgText.textContent = `PRESS POWER: ${t.title}`;
    } else {
      ui.offmsgText.textContent = "TAPE NOT FOUND";
      history.replaceState(null, "", location.pathname);
      setTimeout(() => { if (!on && !pendingTape) ui.offmsgText.textContent = "PRESS POWER"; }, 3500);
    }
  }

  ui.knobCh.style.setProperty("--n", channels.length);
  setKnob();
}

boot();
