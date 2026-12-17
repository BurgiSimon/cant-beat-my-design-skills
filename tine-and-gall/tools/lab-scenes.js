// Tine & Gall · bath lab scenes (part 2 of the engine): scripted, deterministic exercises of every SPEC 5.11 method.
//
//   ?scene=stylus&phase=hover|drag|relax   a scripted stylus path (hover, then a pressed drag), pointer frames of 1/30 s
//   ?scene=drops&age=0.6                    drops thrown into stirred water (pigments cycle the plate palette)
//   ?scene=ripples&age=0.3                  drops and a fast hover, caught while the rings run
//   ?scene=sheets&lay=0.5&hold=3            DOM cards over the bath: deckle, shadow, wicking (deepening under hover)
//   ?scene=rows&f=0.6                       the Pl. VI index rows, each dipped to a different stage
//   ?scene=isolate&f=0.5   ?scene=outline   ?scene=night&v=1   ?scene=charge&v=0.8
//   ?scene=loupe&r=45      (on the print)   ?scene=gall&f=0.5  ?scene=proof&f=0.5   ?scene=lift&P=0.7
//   ?scene=finale&f=0.5&base=2&pigs=8,6,2,0&scale=1     ?scene=yours   ?scene=capture   ?scene=lost
//     (finale: &safe=x,w the open band between the order's cards, CSS px; &night=x,y,w[,h,rise] the night card where
//     it will stand, CSS px; &dry=1 shows the print; finale and yours: &stall=s seconds the main thread stalls between
//     setFinale and the next frame, after which f still counts from the throw's start)
// Every scene leaves window.__lab.captures (PNG data URLs) for lab-shoot.mjs to save, and a caption line.
import { PLATES } from "../js/bath/plates.js";
import { HOUSE } from "../js/bath/ops.js";

export async function runScene(name, lab) {
  const { bath, tick, num, Q, pushScroll, state } = lab;
  const tray = lab.tray();
  const at = (fx, fy) => ({ x: tray.x + tray.w * fx, y: tray.y + tray.h * fy });
  const microtasks = () => new Promise((r) => setTimeout(r, 0));
  const settle = async (n = 3) => { for (let i = 0; i < n; i++) { await microtasks(); tick(1 / 60); } };
  const run = async (sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-6; t += dt) tick(dt); };
  const captures = (window.__lab.captures = []);
  const notes = [];
  let time = 0;
  // the pointer as gesture.js reports it: a point per frame
  const move = (p, down, inside = true) => { time += 1 / 30; bath.pointer({ x: p.x, y: p.y, down, inside, t: time }); tick(1 / 30); };
  const path = (n, f, down) => { for (let i = 0; i <= n; i++) move(f(i / n), down); };
  const showCaptures = (list) => {
    const box = document.createElement("div");
    Object.assign(box.style, { position: "fixed", right: "34px", bottom: "44px", display: "flex", gap: "14px", alignItems: "flex-end", pointerEvents: "none" });
    for (const [c, label, w] of list) {
      const fig = document.createElement("figure");
      fig.style.margin = "0";
      c.style.width = `${w ?? c.width}px`; c.style.display = "block"; c.style.boxShadow = "0 2px 10px rgba(0,0,0,.45)";
      fig.appendChild(c);
      const cap = document.createElement("figcaption");
      cap.textContent = label;
      Object.assign(cap.style, { marginTop: "6px", color: "#ECE6D6", textShadow: "0 1px 2px #000" });
      fig.appendChild(cap);
      box.appendChild(fig);
      captures.push(c.toDataURL("image/png"));
    }
    document.body.appendChild(box);
  };
  const pigName = (i) => `${HOUSE[i]?.no} ${HOUSE[i]?.name}`.toUpperCase();

  pushScroll();
  tick();
  const plate = state.plate;
  const pal = PLATES[plate].palette;

  switch (name) {
    case "stylus": {
      // hover across the upper band, then a pressed S-drag through the middle, then hover again
      const phase = Q.get("phase") || "drag";
      path(26, (k) => at(0.12 + 0.76 * k, 0.24 + 0.05 * Math.sin(k * 9)), false);
      if (phase === "hover") { notes.push("HOVER (ELASTIC E) MID-PATH"); break; }
      path(40, (k) => at(0.14 + 0.72 * k, 0.55 + 0.2 * Math.sin(k * Math.PI * 2)), true);
      path(16, (k) => at(0.5 + 0.3 * Math.cos(k * 5), 0.86), false);
      if (phase === "relax") { move(at(0.5, 0.5), false, false); await run(3); notes.push("3 S AFTER: E RELAXED, D KEPT"); }
      else notes.push("PRESSED DRAG (PERMANENT D) + HOVER");
      break;
    }
    case "drops":
    case "ripples": {
      // stir first, so the drops land in the stirred water (their centres follow D under the click)
      path(30, (k) => at(0.1 + 0.8 * k, 0.5 + 0.25 * Math.sin(k * Math.PI * 3)), true);
      move(at(0.5, 0.5), false, false);
      const spots = [[0.2, 0.3], [0.42, 0.62], [0.63, 0.35], [0.8, 0.7], [0.32, 0.78], [0.55, 0.5], [0.85, 0.25], [0.12, 0.6]];
      spots.forEach(([fx, fy], i) => {
        const p = at(fx, fy);
        bath.throwDrop(p.x, p.y, { r: 26 + (i % 3) * 14, grow: 0.45, pigment: i === 7 ? 8 : undefined });
        tick(1 / 60);
      });
      await settle(4);
      if (name === "ripples") path(10, (k) => at(0.15 + 0.7 * k, 0.15), false);
      await run(num("age", name === "ripples" ? 0.2 : 0.6));
      notes.push(`${bath.userOps.length} USER OPS`, `STATS DROPS ${bath.stats.drops}`);
      break;
    }
    case "sheets": {
      // three cards as store.js publishes them (persistent objects), one mid-lay, one hovered (its stain deepens)
      const lay = num("lay", 0.5);
      const cards = [
        { x: tray.x + 60, y: tray.y + 70, w: 340, h: 230, lay: 1, wick: 1, hover: null },
        { x: tray.x + 460, y: tray.y + 120, w: 300, h: 380, lay: 1, wick: 1, hover: null },
        { x: tray.x + 820, y: tray.y + 60, w: 280, h: 200, lay, wick: 0.6, hover: null },
      ];
      const hold = num("hold", 3);
      bath.setSheets(cards);
      for (let t = 0; t < hold; t += 0.05) {
        cards[1].hover = t < hold * 0.7 ? [cards[1].x + 90 + t * 20, cards[1].y + 200] : null;
        bath.setSheets(cards);
        tick(0.05);
      }
      // the DOM text the card carries (24 px inset), for judging the stain against it
      for (const c of cards) {
        const d = document.createElement("div");
        Object.assign(d.style, {
          position: "fixed", left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px`, padding: "24px",
          boxSizing: "border-box", color: "#1D1C1A", pointerEvents: "none",
          clipPath: `inset(0 ${(1 - c.lay) * 100}% 0 0)`,
        });
        d.innerHTML = `<div style="font:italic 26px/1.05 Playfair,serif;letter-spacing:0;text-transform:none;margin-bottom:12px">The stone, thrown</div>`
          + `<div>Pl. II · ${PLATES[plate].pattern}</div><div style="margin-top:8px;color:#5b574e">Pigments drop, spread and press each other into stones.</div>`;
        document.body.appendChild(d);
      }
      notes.push(`3 SHEETS · LAY ${lay}`, "HOVER ON THE MIDDLE ONE");
      break;
    }
    case "rows": {
      // Pl. VI: the index rows (row td padding-bottom 22 px: the strip sits in the last 19..5 px)
      const f = num("f", 0.6);
      const rows = [];
      for (let i = 0; i < 8; i++) {
        const y = tray.y + 40 + i * 74, x = tray.x + 80, w = tray.w * 0.62;
        const k = Math.min(1, Math.max(0, f * 1.6 - i * 0.12));
        rows.push({ x, y, w, h: 60, plate: i === 7 ? 9 : i, dip: { x0: x + w * (0.3 + 0.08 * i), rise: Math.min(1, k * 2), spread: Math.max(0, k * 2 - 1) * 1, settled: k >= 1 ? 1 : 0 } });
      }
      if (Q.get("yours") === "1") {
        bath.setScroll({ a: 3, Ta: 1.5, b: null, P: 0, snap: true });
        tick();
        path(40, (k) => at(0.2 + 0.6 * k, 0.5), true);
        bath.throwDrop(at(0.4, 0.5).x, at(0.4, 0.5).y, { pigment: 2, r: 60, grow: 0 });
        await settle();
        bath.freezeYours();
        pushScroll(); tick();
      }
      // the index lives on a wide slip (a sheet), as on the site
      const slip = { x: tray.x + 50, y: tray.y + 12, w: tray.w * 0.62 + 60, h: 8 * 74 + 34, lay: 1, wick: 0.5, hover: null };
      bath.setRows(rows);
      bath.setSheets([slip]);
      tick(); tick();
      for (const r of rows) {
        const d = document.createElement("div");
        Object.assign(d.style, { position: "fixed", left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, borderTop: "1px solid rgba(34,31,26,.16)", padding: "8px 0 0", boxSizing: "border-box", pointerEvents: "none", color: "#1D1C1A" });
        d.textContent = r.plate === 9 ? "PL. — · YOURS" : `PL. ${r.plate} · ${PLATES[r.plate].pattern}`;
        document.body.appendChild(d);
      }
      notes.push(`ROWS DIPPED · F ${f}`);
      break;
    }
    case "isolate": {
      const pig = num("pig", pal[1]);
      const p = at(num("fx", 0.45), num("fy", 0.5));
      if (Q.has("set")) bath.setIsolate({ pigment: pig, x: p.x, y: p.y, progress: num("f", 1) });
      else { bath.runFront("isolate", { pigment: pig, x: p.x, y: p.y }); tick(0); await run(num("f", 0.5) * 0.8); }
      if (Q.get("outline") === "1") bath.setOutline({ pigment: pig, pulse: 1 });
      tick(1 / 60);
      notes.push(`ISOLATE ${pigName(pig)}`);
      break;
    }
    case "outline": {
      const pig = num("pig", pal[2]);
      bath.setOutline({ pigment: pig, pulse: num("v", 1) });
      tick(1 / 60);
      notes.push(`OUTLINE ${pigName(pig)}`);
      break;
    }
    case "night": {
      bath.setNight(num("v", 1));
      tick(1 / 60);
      notes.push(`NIGHT ${num("v", 1)}`);
      break;
    }
    case "charge": {
      const p = at(num("fx", 0.55), num("fy", 0.5));
      move(p, false);
      bath.charge(num("v", 0.8));
      await run(0.3);
      notes.push(`CHARGE ${num("v", 0.8)}`);
      break;
    }
    case "loupe": {
      bath.setSkin(0); state.dry = true;
      const p = at(num("fx", 0.5), num("fy", 0.45));
      bath.setLoupe({ x: p.x, y: p.y, r: num("r", 45), on: true });
      tick(1 / 60); tick(1 / 60);
      notes.push(`LOUPE R ${num("r", 45)} · x2.5`);
      break;
    }
    case "gall": {
      const p = at(num("fx", 0.5), num("fy", 0.5));
      bath.runFront("gall", { x: p.x, y: p.y, r: num("r", 0.42 * tray.h) });
      tick(0);
      await settle(2);
      await run(num("f", 0.5) * 1.4);
      notes.push(`GALL F ${num("f", 0.5)}`);
      break;
    }
    case "proof":
    case "pull": {
      if (name === "proof") { bath.setSkin(0); state.dry = true; tick(); }
      else {
        // the user's water first: a drag and two drops travel with the sheet
        path(40, (k) => at(0.2 + 0.6 * k, 0.4 + 0.1 * Math.sin(k * 6)), true);
        bath.throwDrop(at(0.3, 0.6).x, at(0.3, 0.6).y, { pigment: 2, r: 50, grow: 0 });
        await settle();
      }
      const p = at(num("fx", 0.38), num("fy", 0.55));
      const f = num("f", 0.5), total = 0.55 + 0.7, t = f * total;
      bath.runFront(name, { x: p.x, y: p.y });
      tick(0);
      if (t <= 0.55) tick(t);
      else { tick(0.55); await microtasks(); tick(0); tick(t - 0.55); }
      notes.push(`${name.toUpperCase()} F ${f}`);
      break;
    }
    case "lift": {
      // drops on Pl. II, then the sheet changes to Pl. III: the lifted sheet takes them; fresh water after
      bath.setScroll({ a: 2, Ta: 1.3, b: null, P: 0, snap: true }); tick();
      path(30, (k) => at(0.2 + 0.6 * k, 0.5), true);
      bath.throwDrop(at(0.3, 0.4).x, at(0.3, 0.4).y, { pigment: 8, r: 70, grow: 0 });
      await settle();
      const P = num("P", 0.7);
      for (let k = 0; k <= 20; k++) { const pk = (P * k) / 20; bath.setScroll({ a: 2, Ta: 1.3 + pk * 0.1, b: 3, Tb: -0.35 * (1 - smooth(0.54, 0.92, pk)), P: pk }); tick(1 / 30); }
      notes.push(`LIFT P ${P}`, `USER OPS ${bath.userOps.length}`);
      break;
    }
    case "finale": {
      const pigs = (Q.get("pigs") || "8,6,2,0").split(",").map(Number);
      const base = num("base", 2);
      // the band between the order's cards and the night card, as order.js measures them (CSS px)
      const nums = (k) => (Q.get(k) || "").split(",").map(Number);
      const safe = Q.get("safe") ? { x: nums("safe")[0], y: tray.y, w: nums("safe")[1], h: tray.h } : null;
      if (safe && Q.get("night")) { const [x, y, w, h, rise] = nums("night"); safe.night = { x, y, w, ...(h > 0 ? { h } : {}), ...(rise > 0 ? { rise } : {}) }; }
      bath.setFinale({ base, pigments: pigs, scale: num("scale", 1), safe });
      bath.setPalette(7, pigs, 0);
      bath.setScroll({ a: 7, Ta: 0, b: null, P: 0, snap: true });
      tick(num("stall", 0));
      await run(num("f", 1) * 2.64, 1 / 30);
      notes.push(`FINALE BASE ${base} · ${pigs.map((i) => HOUSE[i].no).join("/")} · SCALE ${num("scale", 1)}${safe ? ` · BAND ${safe.x}+${safe.w}${safe.night ? ` · NIGHT ${safe.night.y}` : ""}` : ""}`);
      if (Q.get("cap") === "1") {
        const c = await bath.capture({ plate: 7, dry: true, mirrored: true, width: 960, height: 720 });
        showCaptures([[c, "FINALE PROOF 960×720", 320]]);
      }
      break;
    }
    case "yours": {
      // stir and drop on Pl. III, pull (freeze YOURS), capture it, then order a finale on YOURS
      bath.setScroll({ a: 3, Ta: 1.5, b: null, P: 0, snap: true }); tick();
      path(30, (k) => at(0.15 + 0.7 * k, 0.5 + 0.22 * Math.sin(k * Math.PI * 2)), true);
      move(at(0.5, 0.5), false, false);
      for (const [fx, fy, pg] of [[0.3, 0.35, 2], [0.62, 0.62, 8], [0.75, 0.3, 6]]) bath.throwDrop(at(fx, fy).x, at(fx, fy).y, { pigment: pg, r: 44, grow: 0 });
      await settle(4);
      bath.freezeYours();
      const thumb = await bath.capture({ dry: true, mirrored: true, width: 320, height: 240, withUser: true, plate: 3 });
      const plain = await bath.capture({ dry: true, mirrored: true, width: 320, height: 240, plate: 3, T: PLATES[3].H - 1.1 });
      bath.resetUser();
      bath.setFinale({ base: 9, pigments: [0, 3, 2, 6], scale: 1 });
      bath.setPalette(7, [0, 3, 2, 6], 0);
      bath.setScroll({ a: 7, Ta: 0, b: null, P: 0, snap: true });
      tick(num("stall", 0));
      await run(Q.has("f") ? num("f", 1) * 2.64 : 4.2, 1 / 30);
      const fin = await bath.capture({ plate: 7, dry: true, mirrored: true, width: 320, height: 240 });
      showCaptures([[thumb, "YOURS (FROZEN) 320×240"], [plain, "PL. III PLAIN"], [fin, "FINALE ON YOURS"]]);
      notes.push(`YOURS · ${bath.userOps.length} LIVE USER OPS AFTER RESET`);
      break;
    }
    case "capture": {
      // the drying-line proofs (every plate at its end, 320 x 240) and the finale at two sizes
      const list = [];
      for (let id = 0; id < 7; id++) list.push([await bath.capture({ plate: id, T: id === 0 ? 1.7 : PLATES[id].H - 1.1, dry: true, mirrored: true, width: 320, height: 240 }), `PL. ${id}`, 130]);
      bath.setFinale({ base: 4, pigments: [0, 5, 1, 7], scale: 1.35 });
      const big = await bath.capture({ plate: 7, dry: true, mirrored: true, width: 2048, height: 1536 });
      const mid = await bath.capture({ plate: 7, dry: true, mirrored: true, width: 960, height: 720 });
      list.push([mid, "FINALE 960×720", 220], [big, `FINALE ${big.width}×${big.height}`, 220]);
      showCaptures(list);
      notes.push("CAPTURES 7 × 320×240 · 960×720 · 2048×1536");
      break;
    }
    case "lost": {
      // lose and restore the context; the bath must come back from still water and draw again
      const gl = bath._gl || document.getElementById("bath").getContext("webgl2");
      const ext = gl.getExtension("WEBGL_lose_context");
      const seen = [];
      addEventListener("bathlost", () => seen.push("LOST"));
      addEventListener("bathrestored", () => seen.push("RESTORED"));
      ext.loseContext();
      await new Promise((r) => setTimeout(r, 200));
      tick();
      ext.restoreContext();
      await new Promise((r) => setTimeout(r, 400));
      pushScroll(); tick(); tick();
      notes.push(`EVENTS ${seen.join(" → ") || "NONE"}`, `GL-LIVE ${document.documentElement.classList.contains("gl-live")}`);
      break;
    }
    default:
      notes.push(`UNKNOWN SCENE ${name}`);
  }
  const s = bath.stats;
  notes.push(`FPS ${s.fps} · LEVEL ${s.level} · PENDING ${s.pending ? "YES" : "NO"}`);
  return notes.join(" · ");
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
