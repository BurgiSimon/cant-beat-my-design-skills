// The footer at night: the bath sinks into slate (bath.setNight, scrubbed by the store), the card remembers what you
// did to the water today, and "Back to the first drop" rewinds the whole book: a 1.8 s glide in which every plate
// un-marbles in fast reverse (no cut, no captures).
import { store } from "../core/store.js";
import { hhmm, qs } from "../core/util.js";

export function initNight({ bath, scroll }) {
  const st = store.state;
  const back = qs(".night__back");
  const clock = qs("[data-night-clock]");
  const yoursLine = qs("[data-yours-line]");
  let drops = 0;
  let pulled = false;

  const tickClock = () => {
    if (clock) clock.textContent = hhmm();
  };
  tickClock();
  setInterval(tickClock, 20000);

  // what you did to the bath today
  const say = () => {
    if (!yoursLine) return;
    let t = "You never touched the water. The size is patient.";
    if (pulled) t = `You pulled a sheet${drops ? ` from ${drops} drop${drops === 1 ? "" : "s"}` : ""}. It hangs on the line until morning.`;
    else if (drops) t = `You threw ${drops} drop${drops === 1 ? "" : "s"} today. The skim will take them at six.`;
    yoursLine.textContent = t;
  };
  store.on("drop", () => {
    drops++;
    say();
  });
  store.on("yours", () => {
    pulled = true;
    say();
  });

  back?.addEventListener("click", (e) => {
    e.preventDefault();
    const done = () => {
      st.gliding = false;
      const h = qs("#cover-title");
      h?.setAttribute("tabindex", "-1");
      h?.focus({ preventScroll: true });
      history.replaceState(null, "", "#cover");
    };
    if (st.calm || !scroll.lenis) {
      // calm: the bath crossfades to the cover's stone (no snap)
      store.goto("cover", 0, { snap: false });
      done();
      return;
    }
    // a long glide, not a jump: the plates are scrubbed backwards on the way up
    st.gliding = true;
    scroll.to(0, {
      duration: 1.8,
      easing: (t) => (t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
      onComplete: done,
    });
  });
  return { say };
}
