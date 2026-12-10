// Viewer settings, kept on this device only (localStorage, no cookies).
const KEY = "telly.settings";
const DEFAULTS = { filter: true, static: true };

export const SETTINGS = [
  { key: "filter", label: "SCREEN FILTER", on: "Scanlines, grain, glow", off: "Clean picture" },
  { key: "static", label: "CHANNEL STATIC", on: "Static and hiss between channels", off: "Quick cut" },
];

export function createSettings() {
  let s = { ...DEFAULTS };
  try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* private mode */ }
  const apply = () => {
    document.body.classList.toggle("no-filter", !s.filter);
    document.body.classList.toggle("no-static", !s.static);
  };
  apply();
  return {
    get: (k) => s[k],
    toggle(k) {
      s[k] = !s[k];
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
      apply();
      return s[k];
    },
  };
}
