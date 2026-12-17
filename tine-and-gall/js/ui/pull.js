// The Pull (and the re-wet). A committed hold lays a sheet on the water; the bath runs its wet front and peel, and in
// the peel's wake the page turns to the print skin, element by element, starting where the peel starts. At 1.3 s the
// composition is captured dry and mirrored and hung on YOURS under a red pin. Holding again re-wets the bath.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { scramble } from "../core/motion.js";
import { qs, qsa, wait } from "../core/util.js";

// the chrome that turns over in the wake (everything that is not drawn by the bath)
const WAKE = [".rim", ".ruler", ".crop", ".frame__rect", ".hdr", ".mark", ".hdr__since", ".hdr__btn", ".dryline", ".pin__a", ".dryline__count", ".readouts", ".ro", ".caption", ".cursor", ".glassine", ".sheet__kicker", ".fig__cap", ".cover__cue"];
// mono labels that roll over (rotateX 0 → -90 → 0) as the skin swaps under them
const ROLL = [".ro", ".caption__line", ".hdr__btn .roll", ".hdr__since", ".pin__sheet", ".dryline__count"];

export function initPull({ bath, dryline }) {
  const html = document.documentElement;
  const st = store.state;
  let gesture = null;
  let busy = false;
  let prepared = false;
  let pulled = false;

  function prepare() {
    if (prepared) return;
    prepared = true;
    qsa(WAKE.join(",")).forEach((el) => el.classList.add("wake"));
  }

  // which way the peel runs: away from the tray edge farthest from the press point (the engine's own rule)
  function peel(at) {
    const t = st.tray;
    const c = [
      { dist: t.x + t.w - at.x, dir: [-1, 0] },
      { dist: at.x - t.x, dir: [1, 0] },
      { dist: t.y + t.h - at.y, dir: [0, -1] },
      { dist: at.y - t.y, dir: [0, 1] },
    ].sort((p, q) => q.dist - p.dist)[0];
    return (x, y) => {
      const [dx, dy] = c.dir;
      if (dx > 0) return (x - t.x) / t.w;
      if (dx < 0) return (t.x + t.w - x) / t.w;
      if (dy > 0) return (y - t.y) / t.h;
      return (t.y + t.h - y) / t.h;
    };
  }

  // the skin swap waits for the front; if the bath goes away first (a lost context) the page stays as it is
  let turning = null;
  store.on("nogl", () => {
    turning?.kill();
    turning = null;
    // the print needs the bath: without it the page and the store agree on the wet skin
    html.dataset.skin = "wet";
    st.skin = 1;
    store.emit("skin", 1);
  });

  // the skin swaps in the front's wake: each element's transition waits until the front passes its centre
  function turn(skin, wakeAt, delay) {
    prepare();
    const els = qsa(".wake");
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const w = r.width || r.height ? Math.min(1, Math.max(0, wakeAt(r.left + r.width / 2, r.top + r.height / 2))) : 0;
      el.style.setProperty("--wake", w.toFixed(3));
    }
    turning?.kill();
    turning = gsap.delayedCall(delay, () => {
      turning = null;
      if (bath.isNull) return;
      html.dataset.skin = skin;
      if (st.calm) return;
      for (const el of qsa(ROLL.join(","))) {
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        const w = Math.min(1, Math.max(0, wakeAt(r.left + r.width / 2, r.top + r.height / 2)));
        gsap.timeline({ delay: w * 0.7 })
          .to(el, { rotationX: -90, duration: 0.18, ease: "power2.in" })
          .to(el, { rotationX: 0, duration: 0.42, ease: "expo.out" })
          .set(el, { clearProps: "transform" });
      }
    });
  }

  async function commit(at) {
    if (busy) return;
    if (bath.isNull || html.classList.contains("no-gl")) return; // the Pull needs the bath
    busy = true;
    const toPrint = st.skin > 0.5;
    const wakeAt = peel(at);
    try {
      if (toPrint) {
        store.emit("pull", { at });
        // the wet front first (0.55 s), then the peel (0.7 s); the page turns with the peel
        const front = bath.runFront("pull", { x: at.x, y: at.y });
        turn("print", wakeAt, st.calm ? 0 : 0.55);
        announce("Pulled. The bath is now a dry print; hold again to re-wet it.");
        gsap.delayedCall(st.calm ? 0 : 1.3, () => hangYours());
        await front;
        bath.setSkin(0);
        st.skin = 0;
        store.emit("skin", 0);
      } else {
        store.emit("rewet", { at });
        const front = bath.runFront("rewet", { x: at.x, y: at.y });
        // the re-wet is radial: labels turn back as the circle reaches them
        const t = st.tray;
        const far = Math.hypot(Math.max(at.x - t.x, t.x + t.w - at.x), Math.max(at.y - t.y, t.y + t.h - at.y)) || 1;
        turn("bath", (x, y) => Math.hypot(x - at.x, y - at.y) / far, 0);
        st.stylusM = 0;
        announce("The bath is wet again.");
        await front;
        bath.setSkin(1);
        st.skin = 1;
        store.emit("skin", 1);
      }
    } finally {
      await wait(st.calm ? 0 : 200);
      busy = false;
    }
  }

  // YOURS: the composition, dry and mirrored, hangs on the seventh pin; the order form and the index gain a Yours
  async function hangYours() {
    const drops = bath.userOps.filter((o) => o && (o.type === 1 || o.type === "drop")).length;
    bath.freezeYours();
    const canvas = await bath.capture({ dry: true, mirrored: true, width: 320, height: 240, withUser: true, plate: st.plate });
    dryline.hangYours(canvas, { drops });
    qsa(".pcard--yours, .index__row--yours").forEach((el) => (el.hidden = false));
    if (!pulled) {
      pulled = true;
      store.measure();
    }
    store.emit("yours", { canvas, drops });
  }

  function announce(text) {
    const a = qs("#announce");
    if (a) a.textContent = text;
  }

  // the page's own pull on Pl. V happens inside the tray only: nothing here (the chrome stays wet)
  return {
    setGesture(g) {
      gesture = g;
    },
    commit,
    get pulled() {
      return pulled;
    },
    get busy() {
      return busy;
    },
    // the finale's success borrows the same turn (from the button's position)
    turn,
    peel,
    scrambleLabel: (el, text) => scramble(el, text),
  };
}
