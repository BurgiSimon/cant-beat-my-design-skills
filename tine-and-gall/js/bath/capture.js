// Captures (SPEC 5.10): a plate rendered on its own into offscreen targets (plate pass -> dry display -> composite)
// and read back asynchronously, Y flipped, into a 2D canvas. Used for the drying-line proofs (320 x 240), YOURS, the
// finale proof (960 x 720) and the download (2048 x 1536). The engine supplies the three passes (it owns the
// materials); this module owns the targets, the queue and the readback, so a capture never stalls a frame.
import * as THREE from "three";

export function createCapturer({ renderer, drawPlate, drawDisplay, drawComposite }) {
  const cache = new Map();             // "w x h" -> targets, for the small sizes that recur (proofs, thumbnails)
  let chain = Promise.resolve();
  // bumped by abort (a lost context) and dispose: a capture started before it rejects instead of waiting forever
  let epoch = 0, closed = false;
  const check = (e) => { if (closed || e !== epoch) throw new Error("tine-and-gall: the bath went away; capture abandoned"); };

  function targets(w, h) {
    const key = `${w}x${h}`;
    if (cache.has(key)) return cache.get(key);
    const opt = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    const t = {
      plate: new THREE.WebGLRenderTarget(w, h, { ...opt, count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat }),
      hdr: new THREE.WebGLRenderTarget(w, h, { ...opt, type: THREE.HalfFloatType, format: THREE.RGBAFormat }),
      out: new THREE.WebGLRenderTarget(w, h, { ...opt, type: THREE.UnsignedByteType, format: THREE.RGBAFormat }),
      key,
    };
    if (w * h <= 1024 * 768) {
      cache.set(key, t);
      if (cache.size > 4) { const [k0, t0] = cache.entries().next().value; dispose(t0); cache.delete(k0); }
    }
    return t;
  }
  function dispose(t) { t.plate.dispose(); t.hdr.dispose(); t.out.dispose(); }

  // PIXEL_PACK_BUFFER + fenceSync, for a three without readRenderTargetPixelsAsync
  async function readPBO(t, w, h, buf) {
    const gl = renderer.getContext();
    renderer.setRenderTarget(t);
    const pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, buf.byteLength, gl.STREAM_READ);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    renderer.setRenderTarget(null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const e0 = epoch;
    for (;;) {
      if (closed || e0 !== epoch) { gl.deleteSync(sync); gl.deleteBuffer(pbo); check(e0); }
      const r = gl.clientWaitSync(sync, 0, 0);
      if (r === gl.WAIT_FAILED) throw new Error("tine-and-gall: capture readback failed");
      if (r !== gl.TIMEOUT_EXPIRED) break;
      await new Promise((res) => setTimeout(res, 4));
    }
    gl.deleteSync(sync);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(pbo);
  }

  async function run(opts) {
    const e0 = epoch;
    check(e0);
    const w = Math.max(1, Math.round(opts.width || 320)), h = Math.max(1, Math.round(opts.height || 240));
    const t = targets(w, h);
    try {
      drawPlate(t.plate, opts, w, h);
      drawDisplay(t.hdr, t.plate, opts, w, h);
      drawComposite(t.out, t.hdr, w, h);
      const buf = new Uint8Array(w * h * 4);
      if (typeof renderer.readRenderTargetPixelsAsync === "function") await renderer.readRenderTargetPixelsAsync(t.out, 0, 0, w, h, buf);
      else await readPBO(t.out, w, h, buf);
      check(e0);
      // rows come back bottom-up: flip them into the canvas
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(w, h);
      const row = w * 4;
      for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      ctx.putImageData(img, 0, 0);
      return c;
    } finally {
      if (!cache.has(t.key) || cache.get(t.key) !== t) dispose(t);
    }
  }

  return {
    // one at a time, in order; a failed capture never blocks the next
    capture(opts = {}) {
      const p = chain.then(() => run(opts));
      chain = p.catch(() => {});
      return p;
    },
    dispose() { closed = true; epoch++; for (const t of cache.values()) dispose(t); cache.clear(); },
    // a lost context: every capture in flight or queued rejects
    abort() { epoch++; },
    // after a restored context: the cached targets belong to the lost one
    reset() { cache.clear(); },
  };
}
