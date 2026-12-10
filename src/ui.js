import { displayTitle, localParts } from "./day.js";
const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Build the whole page and return references to the parts the other modules drive. */
export function buildUI(root, channels) {
  // Digits 1-9 then 0, like a real remote. Two-digit channels are keyed in sequence.
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `<button class="rbtn digit${d === 0 ? " zero" : ""}" data-digit="${d}" aria-label="Digit ${d}">${d}</button>`).join("");
  const dialMarks = channels.map((c, i) => `<span style="--i:${i}">${c.number}</span>`).join("");

  root.append(h(`
<div class="room">
 <div class="shell">
  <header class="top">
    <h1 class="wordmark">TELLY</h1>
    <nav>
      <button class="pill" id="guide-btn">Guide</button>
      <button class="pill" id="settings-btn" aria-label="Settings"><span class="lbl">Settings</span><span class="ico" aria-hidden="true">&#9881;</span></button>
      <button class="pill" id="about-btn">About</button>
      <button class="pill" id="mute-btn" aria-pressed="false">Mute</button>
    </nav>
  </header>

  <main class="stage">
    <section class="set" aria-label="Television">
      <div class="cabinet">
        <div class="bezel">
          <div class="screen off" id="screen">
            <div class="picture" id="picture">
              <video id="video" playsinline preload="auto"></video>
              <div class="card" id="card" hidden></div>
            </div>
            <canvas class="static" id="static" width="96" height="72"></canvas>
            <div class="vcr" id="vcr" hidden><b id="vcr-state">STOP</b><span id="vcr-count">0:00:00</span></div>
            <div class="badge" id="badge" hidden></div>
            <div class="osd" id="osd" hidden><b id="osd-ch"></b><span id="osd-name"></span></div>
            <div class="layer scan"></div>
            <canvas class="layer grain" id="grain" width="80" height="60"></canvas>
            <div class="layer vignette"></div>
            <div class="layer glare"></div>
            <button class="tap" id="tap" hidden>TAP TO PLAY</button>
            <button class="offmsg" id="offmsg" aria-label="Press power"><span id="offmsg-text">PRESS POWER</span></button>
          </div>
        </div>
        <div class="panel">
          <div class="brand"><span>telly</span><small>COLOUR</small></div>
          <button class="knob chan" id="knob-ch" aria-label="Next channel"><i class="dial">${dialMarks}</i><b class="cap" id="knob-ch-cap"></b></button>
          <button class="knob vol" id="knob-vol" aria-label="Mute" aria-pressed="false"><b class="cap"></b></button>
          <button class="pwrbtn" id="knob-pwr" aria-label="Power on or off"></button>
          <div class="grille" aria-hidden="true"></div>
        </div>
        <i class="leg l"></i><i class="leg r"></i>
      </div>
      <p class="now" id="now" aria-live="polite">&nbsp;</p>
    </section>

    <aside class="remote" aria-label="Remote control">
      <div class="rav" aria-label="Tape transport">
        <button class="rbtn" id="r-rew" aria-label="Rewind">&#9664;&#9664;</button>
        <button class="rbtn" id="r-pp" aria-label="Play or pause">&#9654;&#10074;&#10074;</button>
        <button class="rbtn" id="r-ff" aria-label="Fast forward">&#9654;&#9654;</button>
        <button class="rbtn" id="r-eject" aria-label="Eject">&#9167;</button>
      </div>
      <div class="rrow">
        <button class="rbtn" id="r-prev" aria-label="CH -, previous channel">CH &minus;</button>
        <button class="rbtn pwr" id="r-pwr" aria-label="ON/OFF">ON/OFF</button>
        <button class="rbtn" id="r-next" aria-label="CH +, next channel">CH +</button>
      </div>
      <div class="rdigits">${digits}</div>
      <div class="rextra">
        <button class="rbtn" id="r-text" aria-label="TEXT">TEXT</button>
        <button class="rbtn" id="r-guide" aria-label="GUIDE">GUIDE</button>
        <button class="rbtn" id="r-av" aria-label="AV, tapes">AV</button>
      </div>
    </aside>
  </main>
 </div>

  <div class="ttwrap" id="guide" hidden></div>

</div>`));

  const $ = (id) => root.querySelector("#" + id);
  return {
    screen: $("screen"), picture: $("picture"), video: $("video"), card: $("card"), staticCanvas: $("static"),
    grain: $("grain"), badge: $("badge"), osd: $("osd"), osdCh: $("osd-ch"), osdName: $("osd-name"), tap: $("tap"), offmsg: $("offmsg"),
    now: $("now"), aboutBtn: $("about-btn"), guide: $("guide"), guideBtn: $("guide-btn"), rGuide: $("r-guide"), rText: $("r-text"), rAv: $("r-av"), rRew: $("r-rew"), rPp: $("r-pp"), rFf: $("r-ff"), rEject: $("r-eject"), vcr: $("vcr"), vcrState: $("vcr-state"), vcrCount: $("vcr-count"), offmsgText: $("offmsg-text"), muteBtn: $("mute-btn"), settingsBtn: $("settings-btn"),
    knobCh: $("knob-ch"), knobVol: $("knob-vol"), knobPwr: $("knob-pwr"), dial: root.querySelector(".dial"),
    rPrev: $("r-prev"), rNext: $("r-next"), rPwr: $("r-pwr"), digitBtns: [...root.querySelectorAll(".digit")],
  };
}

// Card builders (innerHTML for the on-screen cards). Everything here is drawn by us.
export const cards = {
  ident: (ch, item) => `<div class="c-ident"><b class="id-num">${esc(ch.number)}</b><small>${esc(ch.name)}</small><strong>${esc(displayTitle(item))}</strong><em>${item.year ? esc(item.year) : ""}</em></div>`,
  announcer: (text, rating) => `<div class="c-announcer"><i class="c-rating r${esc(rating)}">${esc(rating)}</i><strong>${esc(text)}</strong></div>`,
  continue: () => `<div class="c-filler c-continue"><strong>PROGRAMMES WILL<br>CONTINUE SHORTLY</strong><small>Please stand by</small></div>`,
  closedown: (ch, resume) => `<div class="c-closedown">${closedownSvg()}<div class="c-cd-text"><small>${esc(ch.name)}</small><strong>CLOSEDOWN</strong><span>Programmes resume at ${esc(resume)}</span></div></div>`,
  offair: (ch, resume) => `<div class="c-offair n${esc(ch.number % 12)}">${offairSvg(ch.number)}<div class="c-of-text"><small>${esc(ch.name)}</small><strong>OFF AIR</strong><span>On air from ${esc(resume)}</span></div></div>`,
  filler: () => `<div class="c-filler"><strong>TECHNICAL<br>DIFFICULTIES</strong><small>Please stand by</small></div>`,
  stop: (msg) => `<div class="c-stop"><strong>STOP &#9632;</strong><small>${msg}</small></div>`,
  test: () => `<div class="c-test">${testCardSvg()}<small>NO SIGNAL. RETRYING</small></div>`,
};

/** Hand angles for the real London time at `ms`. */
export function clockAngles(ms) {
  const p = localParts(ms);
  return { hourDeg: ((p.h % 12) + p.min / 60) * 30, minDeg: (p.min + p.s / 60) * 6 };
}
/** Move the hands of an off-air card already on screen to the real time. */
export function tickOffair(root, ms) {
  const h = root.querySelector(".hand-h"), m = root.querySelector(".hand-m");
  if (!h || !m) return;
  const a = clockAngles(ms);
  h.setAttribute("transform", `rotate(${a.hourDeg} 160 76)`);
  m.setAttribute("transform", `rotate(${a.minDeg} 160 76)`);
}

/** Off-air card: a plain colour field per channel with a drawn clock face (no noise, no picture). Our own artwork. */
const OFFAIR_HUES = [210, 28, 150, 330, 48, 265, 185, 8, 100, 240, 20, 300];
function offairSvg(n) {
  const h = OFFAIR_HUES[(n - 1) % OFFAIR_HUES.length];
  const { hourDeg, minDeg } = clockAngles(Date.now());
  const hands = `<g stroke="hsl(${h} 40% 85%)" stroke-width="3" stroke-linecap="round"><path class="hand-h" d="M160 76v-30" transform="rotate(${hourDeg} 160 76)"/><path class="hand-m" d="M160 76v-42" stroke-width="2" transform="rotate(${minDeg} 160 76)"/></g>`;
  const ticks = Array.from({ length: 12 }, (_, i) => `<path d="M160 22v${i % 3 === 0 ? 9 : 5}" transform="rotate(${i * 30} 160 76)"/>`).join("");
  return `<svg viewBox="0 0 320 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g fill="none" stroke="hsl(${h} 40% 80%)" stroke-opacity=".7" stroke-width="2"><circle cx="160" cy="76" r="56"/>${ticks}</g>${hands}
    <circle cx="160" cy="76" r="4" fill="hsl(${h} 40% 85%)"/>
    <rect x="40" y="168" width="240" height="6" rx="3" fill="hsl(${h} 45% 55%)" opacity=".6"/>
  </svg>`;
}

/** Our own closedown card: dusk gradient, rings and a row of colour tabs. Not any broadcaster's test card. */
function closedownSvg() {
  const tabs = ["#e8c14a", "#3fb6b0", "#7fbf4d", "#c7569a", "#d4573a", "#4a69c9"];
  const t = tabs.map((c, i) => `<rect x="${40 + i * 40}" y="170" width="36" height="12" rx="2" fill="${c}"/>`).join("");
  return `<svg viewBox="0 0 320 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g fill="none" stroke="#e8d9a8" stroke-opacity=".55">
      <circle cx="160" cy="82" r="68" stroke-width="1.5"/><circle cx="160" cy="82" r="50" stroke-width="1"/>
      <circle cx="160" cy="82" r="32" stroke-width="1"/><circle cx="160" cy="82" r="15" stroke-width="1"/>
      <path d="M92 82h136M160 12v140" stroke-width=".8"/>
    </g>
    <circle cx="160" cy="82" r="6" fill="#e8d9a8"/>${t}
  </svg>`;
}

/** Our own simple test pattern: bars, grid and a circle. Not any broadcaster's card. */
function testCardSvg() {
  const bars = ["#d8d8d0", "#d8d800", "#00c8c8", "#00c000", "#c800c8", "#c80000", "#0000c8"];
  const w = 320 / bars.length;
  const rects = bars.map((c, i) => `<rect x="${i * w}" y="0" width="${w + 0.5}" height="150" fill="${c}"/>`).join("");
  const grid = Array.from({ length: 9 }, (_, i) => `<line x1="${i * 40}" y1="0" x2="${i * 40}" y2="240" /><line x1="0" y1="${i * 30}" x2="320" y2="${i * 30}"/>`).join("");
  return `<svg viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="320" height="240" fill="#222"/>${rects}
    <rect y="150" width="320" height="90" fill="#303030"/>
    <g stroke="#fff" stroke-opacity=".35" stroke-width=".7">${grid}</g>
    <circle cx="160" cy="120" r="70" fill="none" stroke="#fff" stroke-width="2"/>
    <circle cx="160" cy="120" r="3" fill="#fff"/>
    <rect x="110" y="170" width="100" height="26" fill="#111" stroke="#fff"/>
  </svg>`;
}
