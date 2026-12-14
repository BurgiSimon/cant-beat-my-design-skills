// Wend — the Sky's assets (foundation; read-only): legs.json, the layouts, blobs (cached for the session), textures
// (reference-counted, disposed when no leg holds them) and the progress of the critical set (the board listens).
//
//   const assets = createAssets({ tier, base });
//   await assets.manifest()               → legs.json (normalised: every leg has frame, planes[], anchors, grade, stills)
//   await assets.layout(leg)              → assets/layouts/<leg>.json (or a plain cover fit if there is none yet)
//   assets.blob(file)                     → Promise<Blob>      (file relative to assets/)
//   assets.texture(file, { data, mips })  → Promise<Texture>   (+1 reference; data: straight, no mips)
//   assets.release(file | texture)        → −1 reference; disposed at 0
//   assets.critical(files, label, { est, engine })  → tracks files for onProgress (est: file → expected bytes;
//                                           engine: bytes of the critical set already loaded: three, the stage, fonts)
//   assets.onProgress(fn)                 → off; fn({ loaded, total, label, bytes, totalBytes })
//                                           loaded/total count files; bytes/totalBytes are real bytes (a file's
//                                           expected size until it arrives), the engine's included
//   assets.gpuBytes()                     → the estimate of what's resident
import * as THREE from "three";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ── manifest normalisation: tolerant of small schema drift ──────────────────────────────────────────────────────
function normLeg(id, d) {
  const out = { id, ...d };
  const fr = d.frame || {};
  out.frame = { l: fr.l || fr.L || [2048, 1143], s: fr.s || fr.S || fr.l || [1280, 714] };
  out.planes = (d.planes || []).map((p, i) => ({
    ...p,
    z: p.z ?? p.k ?? i,
    box: p.box || [0, 0, 1, 1],
    files: typeof p.files === "string" ? { l: p.files, s: p.files } : p.files || { l: p.file, s: p.file },
  }));
  out.anchors = d.anchors || {};
  out.grade = d.grade || {};
  out.stills = d.stills || {
    land: { l: `stills/${id}-land-l.webp`, s: `stills/${id}-land-s.webp` },
    port: { l: `stills/${id}-port-l.webp`, s: `stills/${id}-port-s.webp` },
  };
  out.uses = d.uses || d.source?.leg || null;
  return out;
}

export function createAssets({ tier = "l", base = "assets/" } = {}) {
  const blobs = new Map();       // file → Promise<Blob>
  const texs = new Map();        // key → { promise, tex, refs, bytes, file }
  const listeners = new Set();
  const crit = { files: new Set(), done: new Set(), label: "", est: new Map(), size: new Map(), engine: 0 };
  let manifestP = null;
  const layouts = new Map();

  async function fetchRetry(url, { tries = 8, missing = 2 } = {}) {
    let miss = 0;
    for (let i = 0; ; i++) {
      let res;
      try { res = await fetch(url, { cache: "force-cache" }); }
      catch (e) { if (i >= tries) throw e; await wait(250 + i * 250); continue; }
      if (res.ok) return res;
      // the dev server answers 503 (and briefly 404) while it rebuilds
      if (res.status === 404) { if (++miss > missing) { const e = new Error(`404 ${url}`); e.status = 404; throw e; } }
      else if (i >= tries) throw new Error(`${res.status} ${url}`);
      await wait(250 + i * 200);
    }
  }

  function manifest() {
    if (!manifestP) manifestP = fetchRetry(base + "legs.json", { missing: 4 }).then((r) => r.json()).then((j) => {
      const legs = j.legs || j;
      const m = {};
      for (const [id, d] of Object.entries(legs)) if (d && typeof d === "object" && (d.planes || d.frame)) m[id] = normLeg(id, d);
      return m;
    });
    return manifestP;
  }

  function layout(leg) {
    if (!layouts.has(leg)) layouts.set(leg, fetchRetry(`${base}layouts/${leg}.json`, { missing: 1 }).then((r) => r.json()).catch(() => ({ leg, land: {}, port: {} })));
    return layouts.get(leg);
  }

  function blob(file) {
    if (!blobs.has(file)) {
      const p = fetchRetry(base + file, { missing: 6 }).then((r) => r.blob());
      p.catch(() => blobs.delete(file));
      p.then((b) => { crit.size.set(file, b.size); markDone(file); }, () => {});
      blobs.set(file, p);
    }
    return blobs.get(file);
  }

  function progress() {
    let bytes = crit.engine, totalBytes = crit.engine;
    for (const f of crit.files) {
      const b = crit.size.get(f) ?? crit.est.get(f) ?? 0;
      totalBytes += b;
      if (crit.done.has(f)) bytes += b;
    }
    return { loaded: crit.done.size, total: crit.files.size, label: crit.label, bytes, totalBytes };
  }
  function emit() {
    const ev = progress();
    for (const fn of listeners) { try { fn(ev); } catch (e) { console.error(e); } }
  }
  function markDone(file) {
    if (crit.files.has(file) && !crit.done.has(file)) { crit.done.add(file); emit(); }
  }
  function critical(files, label = "", { est = {}, engine = 0 } = {}) {
    crit.label = label;
    crit.engine = engine || crit.engine;
    for (const [f, b] of Object.entries(est)) crit.est.set(f, b);
    for (const f of files) crit.files.add(f);
    emit();
    for (const f of files) blobs.get(f)?.then(() => markDone(f), () => {});
  }
  function onProgress(fn) {
    listeners.add(fn);
    fn(progress());
    return () => listeners.delete(fn);
  }

  async function texture(file, { data = false, mips = !data, wrap = null } = {}) {
    const key = `${file}|${data ? "d" : "p"}|${wrap || ""}`;
    let t = texs.get(key);
    if (t) { t.refs++; return t.promise; }
    t = { refs: 1, tex: null, bytes: 0, file };
    texs.set(key, t);
    t.promise = (async () => {
      let bmp;
      for (let i = 0; ; i++) {
        const b = await blob(file);
        try {
          bmp = await createImageBitmap(b, { imageOrientation: "flipY", premultiplyAlpha: data ? "none" : "premultiply", colorSpaceConversion: "none" });
          break;
        } catch (e) {
          // a truncated body (a file caught mid-write) is fetched again
          blobs.delete(file);
          if (i >= 2) throw e;
          await wait(500 * (i + 1));
        }
      }
      const tex = new THREE.Texture(bmp);
      tex.colorSpace = THREE.NoColorSpace;
      tex.flipY = false;
      tex.premultiplyAlpha = false;
      tex.generateMipmaps = mips;
      tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = mips ? 4 : 1;
      if (wrap === "repeat") tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      else if (wrap === "mirror") { tex.wrapS = THREE.MirroredRepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; }
      else if (wrap === "repeat-x") { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; }
      else tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      tex.userData.file = file;
      tex.userData.key = key;
      t.tex = tex;
      t.bytes = bmp.width * bmp.height * 4 * (mips ? 4 / 3 : 1);
      return tex;
    })();
    t.promise.catch(() => texs.delete(key));
    return t.promise;
  }

  function release(x) {
    const key = typeof x === "string" ? [...texs.keys()].find((k) => k.startsWith(x + "|")) : x?.userData?.key;
    const t = key && texs.get(key);
    if (!t) return;
    if (--t.refs > 0) return;
    texs.delete(key);
    if (t.tex) { t.tex.image?.close?.(); t.tex.dispose(); }
    else t.promise.then((tex) => { tex.image?.close?.(); tex.dispose(); }, () => {});
  }

  // after a lost context: forget the GPU side, keep the blobs
  function dropTextures() {
    for (const t of texs.values()) if (t.tex) { try { t.tex.dispose(); } catch {} }
    texs.clear();
  }

  const gpuBytes = () => { let n = 0; for (const t of texs.values()) n += t.bytes; return n; };
  const pick = (files) => (files ? files[tier] || files.l || files.s : null);

  return { tier, base, manifest, layout, blob, texture, release, critical, onProgress, gpuBytes, pick, dropTextures, _texs: texs };
}
