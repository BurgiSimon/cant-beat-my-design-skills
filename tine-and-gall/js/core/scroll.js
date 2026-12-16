// Scroll: Lenis on the window, driven by the gsap ticker. The feel is chosen from the input: the first ten wheel events
// are timed, and a trackpad (faster than 50 events/s) gets a short 0.15 s glide, a notched wheel a long 0.85 s one.
// Touch keeps native scroll. Under reduced motion there is no Lenis at all.
import Lenis from "lenis";
import { gsap } from "gsap";

const expoOut = (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t));

export function createScroll({ calm }) {
  gsap.ticker.lagSmoothing(0);
  if (calm) {
    return {
      lenis: null,
      raf() {},
      to(y, { onComplete } = {}) {
        scrollTo({ top: y, behavior: "instant" });
        onComplete?.();
      },
      stop() {},
      start() {},
    };
  }
  const lenis = new Lenis({
    lerp: 0, // duration-based: every move decelerates the same way
    duration: 0.85,
    easing: expoOut,
    smoothWheel: true,
    syncTouch: false,
    autoRaf: false,
    anchors: false,
    respectReducedMotion: false,
  });
  let n = 0;
  let t0 = 0;
  const onWheel = () => {
    if (n++ === 0) t0 = performance.now();
    if (n === 10) {
      const rate = 9 / Math.max(0.001, (performance.now() - t0) / 1000);
      lenis.options.duration = rate > 50 ? 0.15 : 0.85;
      removeEventListener("wheel", onWheel);
    }
  };
  addEventListener("wheel", onWheel, { passive: true });
  return {
    lenis,
    raf(timeSec) {
      lenis.raf(timeSec * 1000);
    },
    to(y, { immediate = false, duration, easing, onComplete } = {}) {
      if (immediate) {
        lenis.scrollTo(y, { immediate: true, force: true });
        scrollTo({ top: y, behavior: "instant" });
        onComplete?.();
        return;
      }
      lenis.scrollTo(y, { duration, easing, force: true, onComplete: () => onComplete?.() });
    },
    stop() {
      lenis.stop();
    },
    start() {
      lenis.start();
    },
  };
}
