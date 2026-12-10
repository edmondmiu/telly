// Canvas static, grain, and the WebAudio noise burst. Video audio never touches WebAudio.

function paintNoise(canvas, alpha = 255, contrast = 1) {
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 255 * contrast;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = alpha;
  }
  ctx.putImageData(img, 0, 0);
}

export function createEffects({ staticCanvas, grain }) {
  let audio = null, gain = null, noiseBuf = null, tone = null, toneWanted = false;
  let muted = false, staticRaf = 0, grainTimer = 0, loading = false, bursting = false;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Faint animated grain at about 12 fps; cheap on a tiny canvas.
  function startGrain() {
    if (grainTimer) return;
    if (calm()) { paintNoise(grain, 40); return; } // one still frame, no flicker
    grainTimer = setInterval(() => paintNoise(grain, 40), 85);
  }
  function stopGrain() { clearInterval(grainTimer); grainTimer = 0; }

  function showStatic() {
    staticCanvas.classList.add("on");
    if (calm()) { // a brief grey fade instead of flickering noise
      const c = staticCanvas.getContext("2d");
      c.fillStyle = "#777"; c.fillRect(0, 0, staticCanvas.width, staticCanvas.height);
      staticCanvas.classList.add("calm");
      return;
    }
    staticCanvas.classList.remove("calm");
    const frame = () => { paintNoise(staticCanvas, 255, 1); staticRaf = requestAnimationFrame(frame); };
    if (!staticRaf) frame();
  }
  function hideStatic() {
    staticCanvas.classList.remove("on", "calm");
    cancelAnimationFrame(staticRaf);
    staticRaf = 0;
  }

  /** Must be called inside a user gesture (iOS). Safe to call repeatedly. */
  function initAudio() {
    try {
      if (!audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
        gain = audio.createGain();
        gain.gain.value = muted ? 0 : 0.18;
        gain.connect(audio.destination);
        noiseBuf = audio.createBuffer(1, audio.sampleRate * 0.8, audio.sampleRate);
        const ch = noiseBuf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      }
      if (audio.state !== "running") audio.resume().catch(() => {});
    } catch { /* no audio is fine */ }
  }

  function noiseBurst(ms) {
    if (!audio || !noiseBuf) return;
    if (audio.state !== "running") audio.resume().catch(() => {}); // iPad lock suspends the context (iOS also reports "interrupted")
    const src = audio.createBufferSource();
    src.buffer = noiseBuf;
    const env = audio.createGain();
    const t = audio.currentTime;
    env.gain.setValueAtTime(1, t);
    env.gain.linearRampToValueAtTime(0, t + ms / 1000);
    src.connect(env).connect(gain);
    src.start(t);
    src.stop(t + ms / 1000 + 0.05);
  }

  function setMuted(m) {
    muted = m;
    if (gain) gain.gain.value = m ? 0 : 0.18;
    if (tone) tone.g.gain.value = m ? 0 : 0.03;
  }

  /** Quiet 1 kHz sine for the closedown card. Respects mute; off when `on` is false. */
  function setTone(on) {
    toneWanted = on;
    if (on && audio && audio.state !== "running") audio.resume().catch(() => {});
    if (!on) {
      if (tone) { try { tone.o.stop(); } catch { /* already stopped */ } tone.o.disconnect(); tone.g.disconnect(); tone = null; }
      return;
    }
    if (tone || !audio) return;
    try {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "sine"; o.frequency.value = 1000;
      g.gain.value = muted ? 0 : 0.03;
      o.connect(g).connect(audio.destination);
      o.start();
      tone = { o, g };
    } catch { /* no audio is fine */ }
  }

  /** Static picture plus noise for `ms`, then resolve. */
  function staticBurst(ms) {
    if (document.body.classList.contains("no-static")) return new Promise((res) => setTimeout(res, 120));
    bursting = true;
    showStatic();
    noiseBurst(ms);
    return new Promise((res) => setTimeout(() => { bursting = false; if (!loading) hideStatic(); res(); }, ms));
  }

  /** Static stays on screen while the picture is loading (tuning), silently. */
  function setLoading(v) {
    if (v === loading) return;
    loading = v;
    if (v) showStatic(); else if (!bursting) hideStatic();
  }

  return { startGrain, stopGrain, showStatic, hideStatic, staticBurst, setLoading, initAudio, setMuted, setTone };
}
