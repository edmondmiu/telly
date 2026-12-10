import "./style.css";
import { buildUI } from "./ui.js";
import { createEffects } from "./effects.js";
import { createPlayer } from "./player.js";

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
  const ui = buildUI(root, channels);
  const fx = createEffects({ staticCanvas: ui.staticCanvas, grain: ui.grain });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const player = createPlayer({
    video: ui.video, card: ui.card, tap: ui.tap, epochMs: Date.parse(data.epoch),
    onNow: showNow,
  });

  let on = false, muted = false, index = Math.max(0, channels.findIndex((c) => c.type === "archive")), osdTimer = 0, change = 0;

  function showNow({ item, live, upcoming, trouble }) {
    if (live) ui.now.innerHTML = `Live: ${esc(live.name)} on ${esc(live.service)}. Opens in a new tab.`;
    else if (item) {
      const yr = item.year ? ` (${esc(item.year)})` : "";
      const label = trouble ? "Technical difficulties" : upcoming ? "Next" : "Now";
      ui.now.innerHTML = `<span>${label}: &ldquo;${esc(item.title)}&rdquo;${yr}</span> <a href="${esc(item.archiveUrl)}" target="_blank" rel="noopener">via archive.org</a>`;
    } else ui.now.textContent = trouble ? "No signal. Retrying every minute." : " ";
  }

  function showOsd(ch) {
    ui.osdCh.textContent = "CH " + ch.number;
    ui.osdName.textContent = ch.name;
    ui.osd.hidden = false;
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => (ui.osd.hidden = true), 3000);
  }

  function setKnob() { ui.knobCh.style.setProperty("--rot", `${index * (360 / channels.length)}deg`); }

  function tuneTo(i) {
    index = (i + channels.length) % channels.length;
    const ch = channels[index];
    const id = ++change;
    setKnob();
    if (ch.type === "live") ui.osd.hidden = true; else showOsd(ch);
    ui.picture.classList.remove("roll");
    void ui.picture.offsetWidth; // restart the animation
    // Start the video straight away (we may be inside a user gesture); static covers the picture.
    player.tune(ch);
    const ms = 300 + Math.random() * 300;
    fx.staticBurst(ms).then(() => { if (id === change) ui.picture.classList.add("roll"); });
  }

  function powerOn() {
    on = true;
    fx.initAudio(); // inside the gesture
    ui.screen.classList.remove("off");
    ui.screen.classList.add("warm");
    document.body.classList.add("is-on");
    setTimeout(() => ui.screen.classList.remove("warm"), 900);
    fx.startGrain();
    tuneTo(index);
  }
  function powerOff() {
    on = false;
    change++;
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
    ui.muteBtn.textContent = muted ? "Unmute" : "Mute";
    ui.muteBtn.setAttribute("aria-pressed", String(muted));
    ui.knobVol.classList.toggle("muted", muted);
  }

  ui.offmsg.onclick = ui.rPwr.onclick = ui.knobPwr.onclick = power;
  ui.rNext.onclick = ui.knobCh.onclick = () => step(1);
  ui.rPrev.onclick = () => step(-1);
  ui.muteBtn.onclick = ui.knobVol.onclick = mute;
  ui.aboutBtn.onclick = () => ui.about.showModal();
  ui.about.addEventListener("click", (e) => { if (e.target === ui.about) ui.about.close(); });
  ui.digitBtns.forEach((b) => (b.onclick = () => direct(Number(b.dataset.ch))));

  function direct(n) {
    const i = channels.findIndex((c) => c.number === n);
    if (i < 0) return;
    if (on) tuneTo(i); else { index = i; powerOn(); }
  }

  document.addEventListener("keydown", (e) => {
    if (ui.about.open || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === "p" || k === "P" || k === " ") { e.preventDefault(); power(); }
    else if (k === "m" || k === "M") mute();
    else if (k === "ArrowUp" || k === "ArrowRight") { e.preventDefault(); step(1); }
    else if (k === "ArrowDown" || k === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (/^[1-9]$/.test(k)) direct(Number(k));
    else if (!on && k.length === 1) powerOn();
  });

  // Swipe on the screen: 40 px threshold, ignore starts within 20 px of the edge.
  let sx = null, sy = 0;
  ui.screen.addEventListener("touchstart", (e) => {
    const t = e.touches[0], r = ui.screen.getBoundingClientRect();
    sx = t.clientX - r.left < 20 || r.right - t.clientX < 20 ? null : t.clientX;
    sy = t.clientY;
  }, { passive: true });
  ui.screen.addEventListener("touchend", (e) => {
    if (sx === null || !on) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    sx = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  ui.knobCh.style.setProperty("--n", channels.length);
  setKnob();
}

boot();
