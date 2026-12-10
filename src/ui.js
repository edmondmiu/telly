import { TAKEDOWN_EMAIL, SOURCE_URL } from "./config.js";

const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Build the whole page and return references to the parts the other modules drive. */
export function buildUI(root, channels) {
  const digits = channels.map((c) => `<button class="rbtn digit" data-ch="${c.number}" aria-label="Channel ${c.number}, ${esc(c.name)}">${c.number}</button>`).join("");
  const dialMarks = channels.map((c, i) => `<span style="--i:${i}">${c.number}</span>`).join("");
  const sourceLink = /^https?:/.test(SOURCE_URL) ? `<p class="small"><a href="${esc(SOURCE_URL)}" target="_blank" rel="noopener">Source code</a></p>` : "";
  const cols = channels.length <= 5 ? channels.length : Math.ceil(channels.length / Math.ceil(channels.length / 5));

  root.append(h(`
<div class="room">
 <div class="shell">
  <header class="top">
    <h1 class="wordmark">TELLY</h1>
    <nav>
      <button class="pill" id="guide-btn">Guide</button>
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
            <div class="osd" id="osd" hidden><b id="osd-ch"></b><span id="osd-name"></span></div>
            <div class="layer scan"></div>
            <canvas class="layer grain" id="grain" width="80" height="60"></canvas>
            <div class="layer vignette"></div>
            <div class="layer glare"></div>
            <button class="tap" id="tap" hidden>TAP TO PLAY</button>
            <button class="offmsg" id="offmsg" aria-label="Press power"><span>PRESS POWER</span></button>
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
      <div class="rrow">
        <button class="rbtn" id="r-prev" aria-label="CH -, previous channel">CH &minus;</button>
        <button class="rbtn pwr" id="r-pwr" aria-label="ON/OFF">ON/OFF</button>
        <button class="rbtn" id="r-next" aria-label="CH +, next channel">CH +</button>
      </div>
      <div class="rdigits" style="--cols:${cols}">${digits}</div>
      <button class="rbtn guide" id="r-guide" aria-label="TV guide">GUIDE</button>
    </aside>
  </main>
 </div>

  <div class="ttwrap" id="guide" hidden></div>

  <dialog id="about" class="about">
    <form method="dialog"><button class="x" aria-label="Close">&times;</button></form>
    <h2>About TELLY</h2>
    <p>A retro telly. Old films play on a fixed schedule, so everyone who tunes in sees the same thing at the same moment. Everything plays from the Internet Archive.</p>
    <p>The films remain their owners' copyright. Nothing is hosted here.</p>
    <p>This is not affiliated with the Internet Archive, the BBC, ITV or any broadcaster. No cookies, no tracking, no ads.</p>
    <h3>Takedown</h3>
    <p>Rights holder? Email <a class="mail" href="mailto:${esc(TAKEDOWN_EMAIL)}">${esc(TAKEDOWN_EMAIL)}</a> and the title comes off the schedule. To remove a film from the Archive itself, see <a href="https://help.archive.org" target="_blank" rel="noopener">https://help.archive.org</a>.</p>
    ${sourceLink}
  </dialog>
</div>`));

  const $ = (id) => root.querySelector("#" + id);
  return {
    screen: $("screen"), picture: $("picture"), video: $("video"), card: $("card"), staticCanvas: $("static"),
    grain: $("grain"), osd: $("osd"), osdCh: $("osd-ch"), osdName: $("osd-name"), tap: $("tap"), offmsg: $("offmsg"),
    now: $("now"), about: $("about"), aboutBtn: $("about-btn"), guide: $("guide"), guideBtn: $("guide-btn"), rGuide: $("r-guide"), muteBtn: $("mute-btn"),
    knobCh: $("knob-ch"), knobVol: $("knob-vol"), knobPwr: $("knob-pwr"), dial: root.querySelector(".dial"),
    rPrev: $("r-prev"), rNext: $("r-next"), rPwr: $("r-pwr"), digitBtns: [...root.querySelectorAll(".digit")],
  };
}

// Card builders (innerHTML for the on-screen cards).
export const cards = {
  ident: (ch, item) => `<div class="c-ident"><small>${esc(ch.name)}</small><strong>${esc(item.title)}</strong><em>${item.year ? esc(item.year) : ""}</em></div>`,
  filler: () => `<div class="c-filler"><strong>TECHNICAL<br>DIFFICULTIES</strong><small>Please stand by</small></div>`,
  test: () => `<div class="c-test">${testCardSvg()}<small>NO SIGNAL. RETRYING</small></div>`,
};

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
