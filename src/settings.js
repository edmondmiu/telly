// Viewer settings, kept on this device only (localStorage, no cookies).
const KEY = "telly.settings";
const DEFAULTS = { filter: true, static: true, advisory: "all" };

export const SETTINGS = [
  { key: "filter", label: "SCREEN FILTER", on: "Scanlines, grain, glow", off: "Clean picture" },
  { key: "static", label: "CHANNEL STATIC", on: "Static and hiss between channels", off: "Quick cut" },
  // Cycles on tap. Programmes skipped here are replaced on this device only; the shared schedule is unchanged.
  { key: "advisory", label: "PROGRAMME ADVISORY", options: [
    { value: "all", name: "Show all", text: "Everything as scheduled" },
    { value: "skip", name: "Skip 15 and 18", text: "Adult programmes are replaced" },
    { value: "family", name: "Family viewing", text: "PG, 15 and 18 are replaced" },
  ] },
];

export function createSettings() {
  let s = { ...DEFAULTS };
  try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* private mode */ }
  const apply = () => {
    document.body.classList.toggle("no-filter", !s.filter);
    document.body.classList.toggle("no-static", !s.static);
  };
  apply();
  const listeners = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };
  return {
    get: (k) => s[k],
    onChange: (fn) => listeners.push(fn),
    /** Advance a multi-choice setting to its next option. */
    cycle(k) {
      const opt = SETTINGS.find((o) => o.key === k).options;
      const i = opt.findIndex((o) => o.value === s[k]);
      const was = s[k];
      s[k] = opt[(i + 1) % opt.length].value;
      save();
      listeners.forEach((f) => f(k, s[k], was));
      return s[k];
    },
    toggle(k) {
      s[k] = !s[k];
      save();
      apply();
      return s[k];
    },
  };
}
