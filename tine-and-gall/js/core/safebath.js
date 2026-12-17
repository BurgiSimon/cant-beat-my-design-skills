// The page talks to the bath only through this wrapper: every SPEC 5.11 call exists, a missing or throwing engine
// method never breaks the page (it warns once and degrades), and the engine can arrive after the page is running.

const METHODS = {
  frame: undefined,
  resize: undefined,
  setTray: undefined,
  setScroll: undefined,
  setSheets: undefined,
  setRows: undefined,
  pointer: undefined,
  throwDrop: -1,
  runFront: "promise",
  charge: undefined,
  setSkin: undefined,
  setLoupe: undefined,
  setIsolate: undefined,
  setOutline: undefined,
  setNight: undefined,
  setPalette: undefined,
  setFinale: undefined,
  setIntro: undefined,
  resetUser: undefined,
  freezeYours: undefined,
  capture: "null-promise",
  pigmentAt: -1,
  dispose: undefined,
  hand: null,
  undo: "promise",
};

const fallback = (kind) => (kind === "promise" ? Promise.resolve() : kind === "null-promise" ? Promise.resolve(null) : kind);

// a bath that does nothing, for no-GL, ?nogl, a failed import or a lost context
export function nullBath() {
  const b = { ready: Promise.resolve(), userOps: [], stats: { fps: 0, tier: "none", drops: 0, ops: 0 }, isNull: true };
  for (const [k, v] of Object.entries(METHODS)) b[k] = () => fallback(v);
  return b;
}

export function safeBath() {
  let impl = nullBath();
  const warned = new Set();
  // promises handed out by the real engine: a detached engine never settles its own, so detach settles them
  const pending = new Set();
  let frameFails = 0;
  const warn = (name, e) => {
    if (warned.has(name)) return;
    warned.add(name);
    console.warn(`[tine-and-gall] bath.${name} ${e ? `failed: ${e.message || e}` : "is missing"}; the page carries on without it.`);
  };
  const call = (name, args) => {
    const f = impl[name];
    if (typeof f !== "function") {
      if (!impl.isNull) warn(name);
      return fallback(METHODS[name]);
    }
    try {
      const r = f.apply(impl, args);
      if (name === "frame") frameFails = 0;
      // async methods must never reject into the page, nor hang it if the engine goes away before they settle
      if (r && typeof r.then === "function" && !impl.isNull) {
        return new Promise((res) => {
          const settle = (v) => {
            pending.delete(settle);
            res(v);
          };
          settle.fallback = () => settle(fallback(METHODS[name]) ?? null);
          pending.add(settle);
          // a rejection because the bath has just been lost is not news: the loss is reported once, by main.js. (A lost
          // context keeps the suspended engine attached, so the page's no-gl state, or the engine's own word, says so.)
          const was = impl;
          const lost = (e) => document.documentElement.classList.contains("no-gl") || /\b(bath is lost|context was lost)\b/.test(e?.message || "");
          r.then(settle, (e) => {
            settle.fallback();
            setTimeout(() => impl === was && !lost(e) && warn(name, e), 0);
          });
        });
      }
      return r;
    } catch (e) {
      warn(name, e);
      // three failed frames in a row: the bath is frozen, and the page is told so it can fall back
      if (name === "frame" && ++frameFails === 3) api.onFail?.();
      return fallback(METHODS[name]);
    }
  };
  const api = {
    get isNull() { return !!impl.isNull; },
    get ready() { return impl.ready || Promise.resolve(); },
    get userOps() {
      try { return Array.isArray(impl.userOps) ? impl.userOps : []; } catch { return []; }
    },
    get stats() {
      try { return impl.stats || {}; } catch { return {}; }
    },
    attach(real) { impl = real || nullBath(); },
    detach() {
      const old = impl;
      impl = nullBath();
      frameFails = 0;
      [...pending].forEach((settle) => settle.fallback());
      return old;
    },
    onFail: null,
    has(name) { return typeof impl[name] === "function"; },
  };
  for (const name of Object.keys(METHODS)) api[name] = (...args) => call(name, args);
  return api;
}
