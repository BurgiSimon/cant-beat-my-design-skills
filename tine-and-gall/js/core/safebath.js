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
      // async methods must never reject into the page
      if (r && typeof r.then === "function") return r.catch((e) => (warn(name, e), fallback(METHODS[name]) ?? null));
      return r;
    } catch (e) {
      warn(name, e);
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
      return old;
    },
    has(name) { return typeof impl[name] === "function"; },
  };
  for (const name of Object.keys(METHODS)) api[name] = (...args) => call(name, args);
  return api;
}
