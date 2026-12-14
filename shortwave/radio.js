import { stations } from "./stations.js";
import { Receiver } from "./sound.js";
import { createScene } from "./scene.js";

const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const receiver = new Receiver();
const art = $(".landscapes");
const scene = createScene(art, $("#sky"), key => {
  if (playing && !tuning) receiver.chime(key);
});
const contrast = matchMedia("(forced-colors: active)");
const directory = $("#directory");
const dial = $("#dial");
const band = $(".band");
const volume = $("#volume");
const presets = [];
const dots = [];
let current;
let clock;
let onlySaved = false;
let playing = false;
let tuning = false;
let saved = new Set();
let lastVolume = 65;
let noticeTimeout;
let hintTimeout;
let still = false;
let animate = true;

try {
  animate = localStorage.getItem("shortwave.motion") !== "off";
  saved = new Set(JSON.parse(localStorage.getItem("shortwave.saved")));
  const level = Number(localStorage.getItem("shortwave.level"));
  if (level > 0 && level <= 100) lastVolume = level;
} catch { /* Storage can be disabled. The session still works. */ }

function label(button, name, shortcut = "") {
  button.setAttribute("aria-label", name);
  button.title = name + (shortcut && ` (${shortcut})`);
}

function notice(text) {
  clearTimeout(noticeTimeout);
  $(".message").textContent = text;
  noticeTimeout = setTimeout(() => $(".message").textContent = "", 2500);
}

// Keep focus and playback when saving, filtering, or returning to the dial.
function refreshDirectory() {
  let count = 0;
  stations.forEach((station, i) => {
    const marked = saved.has(station.id);
    if (marked) count++;
    const row = presets[i];
    row.hidden = onlySaved && !marked;
    row.querySelector(".preset").setAttribute("aria-current", i === current);
    row.querySelector(".preset svg").toggleAttribute("hidden", i !== current);
    const save = row.querySelector(".save");
    save.classList.toggle("marked", marked);
    label(save, marked ? `Remove ${station.name} from saved` : `Save ${station.name}`);
    if (i === current) {
      $("#favorite").setAttribute("aria-pressed", marked);
      $("#favorite").title = marked ? "Remove from saved" : "Save station";
    }
  });
  $("#saved span").textContent = count;
  $("#all").setAttribute("aria-pressed", !onlySaved);
  $("#saved").setAttribute("aria-pressed", onlySaved);
  $(".empty").hidden = !onlySaved || count > 0;
}

function toggleSaved(i) {
  const { id } = stations[i];
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  try { localStorage.setItem("shortwave.saved", JSON.stringify([...saved])); } catch { /* Session only */ }
  refreshDirectory();
  if (directory.open && onlySaved) {
    const visible = presets.filter(row => !row.hidden);
    (visible[0]?.querySelector(".save") || $("#all")).focus();
  }
}

for (const [i, s] of stations.entries()) {
  const row = document.createElement("li");
  row.innerHTML = `
    <button class="preset">
      <img src="assets/${s.id}.webp" alt="" fetchpriority="low">
      <span>${s.name}<small class="mono">${s.fm} FM</small></span>
      <svg aria-hidden="true"><use href="#broadcast"/></svg>
    </button>
    <button class="save"><svg aria-hidden="true"><use href="#heart"/></svg></button>`;
  row.querySelector(".preset").onclick = () => { tune(i); directory.close(); };
  row.querySelector(".save").onclick = () => toggleSaved(i);
  directory.querySelector("ul").append(row);
  presets.push(row);
}
$("#favorite").onclick = () => toggleSaved(current);
$("#browse").onclick = () => directory.showModal();
$("#about").onclick = () => $("#info").showModal();
$("#all").onclick = () => { onlySaved = false; refreshDirectory(); };
$("#saved").onclick = () => { onlySaved = true; refreshDirectory(); };
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.querySelector(".close").onclick = () => dialog.close();
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
  };
});

// A tenth of a MHz per tooth. Labels keep their positions even when the small ticks are hidden.
const position = fm => (fm - 88) * 5 + "%";
const scale = $(".scale");
for (let n = 0; n <= 200; n++) {
  const tick = document.createElement("i");
  if (n % 20 === 0) {
    tick.className = "label";
    const number = document.createElement("span");
    if (n % 40) number.className = "minor";
    number.textContent = 88 + n / 10;
    tick.append(number);
  } else if (n % 10 === 0) tick.className = "unit";
  else if (n % 5 === 0) tick.className = "half";
  scale.append(tick);
}
for (const { fm } of stations) {
  const dot = document.createElement("b");
  dot.className = "channel";
  dot.style.left = position(fm);
  dots.push(dot);
  scale.append(dot);
}

function nearest(fm) {
  const distance = s => Math.abs(s.fm - fm);
  return stations.reduce((best, s, i) => distance(s) < distance(stations[best]) ? i : best, 0);
}

function indicate(fm, index) {
  dial.value = fm;
  dial.setAttribute("aria-valuetext", `${fm.toFixed(1)} FM, ${stations[index].name}`);
  band.style.setProperty("--pos", position(fm));
  dots.forEach((dot, i) => dot.classList.toggle("current", fm === stations[i].fm));
}

function scrub() {
  const fm = Number(dial.value);
  const i = nearest(fm);
  const s = stations[i];
  tuning = true;
  band.classList.add("tuning");
  indicate(fm, i);
  const preview = $("#preview");
  preview.textContent = `${fm.toFixed(1)} FM · ${s.name}`;
  const half = preview.offsetWidth / 2;
  preview.style.left = `clamp(${half}px, ${position(fm)}, 100% - ${half}px)`;
  receiver.static(Math.min(1, Math.abs(fm - s.fm)));
}
dial.addEventListener("input", scrub);
dial.addEventListener("change", () => tune(nearest(Number(dial.value))));
dial.addEventListener("pointerup", () => { if (tuning) tune(nearest(Number(dial.value))); });
dial.addEventListener("pointercancel", () => tune(current));
dial.addEventListener("blur", () => { if (tuning) tune(current); });
dial.addEventListener("keydown", event => {
  const keys = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 1, PageDown: -1 };
  if (event.key in keys) step(keys[event.key]);
  else if (event.key === "Home") tune(0);
  else if (event.key === "End") tune(stations.length - 1);
  else return;
  event.preventDefault();
});

// The eye leaves just the picture and the keyboard shortcuts.
function watch(on) {
  if (on === document.body.classList.contains("watching") || (on && contrast.matches)) return;
  document.body.classList.toggle("watching", on);
  $("main").inert = on;
  label($("#view"), on ? "Show controls" : "Hide controls", "H");
  trace();
}
$("#view").onclick = () => watch(!document.body.classList.contains("watching"));

function updateMotion() {
  const system = motion.matches || contrast.matches;
  still = system || !animate;
  root.classList.toggle("still", still);
  $(".motion-option").hidden = system;
  $("#animate").checked = !still;
  if (contrast.matches) watch(false);
  if (still) {
    for (const el of [art, $("#ident")]) el.getAnimations().forEach(animation => animation.finish());
  }
  scene.motion(!still);
}
$("#animate").onchange = () => {
  animate = $("#animate").checked;
  try { localStorage.setItem("shortwave.motion", animate ? "on" : "off"); } catch { /* Session only */ }
  updateMotion();
  trace();
};
function setTime() { $("time").textContent = clock.format(new Date()); }
setInterval(setTime, 1000);

function landscape(s, initial) {
  const picture = art.querySelector("img");
  const src = `assets/${s.id}.webp`;
  const x = s.light[0] / 1672 * 100 + "%";
  const y = s.light[1] / 941 * 100 + "%";
  // Keep the outgoing print behind the iris while the next one comes into range.
  const old = still || initial ? null : art.cloneNode(true);
  if (old) {
    old.setAttribute("aria-hidden", "true");
    old.style.animation = "none";
    scene.freeze(old);
    art.before(old);
  }
  art.dataset.print = s.id;
  picture.src = src;
  picture.alt = s.alt;
  art.style.cssText = `--art:url(${src}); --fade:${s.id === "metro" ? "24%" : "10%"}; --sky:${s.sky}; --x:${x}; --y:${y}; --pulse:${180 / s.bpm}s`;
  root.style.setProperty("--sky", s.sky);
  root.style.setProperty("--lit", s.lit);
  root.style.setProperty("--ink", s.ink || "#191412");
  $('meta[name="theme-color"]').content = s.sky;
  scene.station(s.id);
  if (!old) return;

  const point = art.querySelector(".signal").getBoundingClientRect();
  const origin = `${point.left + scrollX}px ${point.top + scrollY}px`;
  const reveal = art.animate([
    { clipPath: `circle(0 at ${origin})` },
    { clipPath: `circle(150vmax at ${origin})` },
  ], { duration: 700, easing: "cubic-bezier(.4,0,.2,1)" });
  reveal.onfinish = reveal.oncancel = () => old.remove();
}

function tune(i, fromHash = false) {
  const s = stations[i];
  if (tuning) {
    tuning = false;
    band.classList.remove("tuning");
    receiver.static(0);
  }
  indicate(s.fm, i);
  if (i === current) return;
  const initial = current === undefined;
  current = i;
  if (!fromHash) history.replaceState(null, "", "#" + s.id);
  if (playing) receiver.tune(s);
  landscape(s, initial);
  document.title = `${s.name} · ${s.fm} FM — Shortwave`;
  $("h1").textContent = s.name;
  $("#genres").innerHTML = s.genres.join(" <b>·</b> ");
  $("#frequency").textContent = s.fm + " FM";
  $("#number").textContent = String(i + 1).padStart(2, "0");
  $("#place").textContent = s.place;
  clock = new Intl.DateTimeFormat("en-GB", { timeZone: s.zone, timeStyle: "medium" });
  setTime();
  refreshDirectory();
  if (!initial && !still) {
    $("#ident").animate([{ transform: "translateY(6px)", opacity: .3 }, { transform: "none", opacity: 1 }], { duration: 320 });
  }
}

function step(by) { tune((current + stations.length + by) % stations.length); }
function readHash() { tune(Math.max(0, stations.findIndex(s => "#" + s.id === location.hash)), true); }
window.addEventListener("hashchange", readHash);
readHash();
updateMotion();
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);

function setVolume(level) {
  volume.value = level;
  volume.style.setProperty("--level", level + "%");
  receiver.volume(level / 100);
  if (level) {
    lastVolume = level;
    try { localStorage.setItem("shortwave.level", level); } catch { /* Session only */ }
  }
  label($("#speakerButton"), level ? "Mute" : "Unmute", "M");
  $("#speakerButton use").setAttribute("href", level ? "#speaker" : "#mute");
}
setVolume(lastVolume);
volume.oninput = () => setVolume(Number(volume.value));
$("#speakerButton").onclick = () => setVolume(Number(volume.value) ? 0 : lastVolume);

const scope = $("#scope").getContext("2d");
const samples = new Float32Array(1024);
let frame;
function trace() {
  cancelAnimationFrame(frame);
  if (!playing || still || document.body.classList.contains("watching")) return;
  receiver.waveform(samples);
  scope.clearRect(0, 0, 260, 60);
  scope.lineWidth = 3;
  scope.strokeStyle = stations[current].ink || "#191412";
  scope.beginPath();
  for (let i = 0; i < samples.length; i += 4) {
    scope.lineTo(i * 260 / samples.length, 30 + 27 * Math.tanh(samples[i] * 6));
  }
  scope.stroke();
  frame = requestAnimationFrame(trace);
}
for (const query of [motion, contrast]) {
  query.addEventListener("change", () => { updateMotion(); trace(); });
}

function showPlayback(state) {
  playing = state;
  document.body.classList.toggle("playing", playing);
  label($("#play"), playing ? "Pause" : "Play", "Space");
  const hint = $(".hint");
  const invite = on => {
    hint.classList.toggle("invite", on);
    hint.querySelector("span").textContent = on ? "Tap the sky to play along" : "Drag to tune";
  };
  clearTimeout(hintTimeout);
  invite(playing);
  if (playing) hintTimeout = setTimeout(() => invite(false), 6500);
  trace();
}

async function togglePlayback() {
  if (playing) {
    receiver.pause();
    showPlayback(false);
    return;
  }
  try {
    await receiver.play(stations[current]);
    showPlayback(true);
  } catch {
    notice("Audio couldn’t start. Check your browser’s sound settings and try again.");
  }
}
$("#play").onclick = togglePlayback;
window.addEventListener("pagehide", () => {
  if (playing) { receiver.pause(); showPlayback(false); }
});

if (document.fullscreenEnabled) {
  $("#fullscreen").hidden = false;
  $("#fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch { notice("Fullscreen isn’t available in this window."); }
  };
  document.addEventListener("fullscreenchange", () => {
    label($("#fullscreen"), document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen");
    $("#fullscreen use").setAttribute("href", document.fullscreenElement ? "#shrink" : "#expand");
  });
}

document.addEventListener("keydown", e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || $("dialog[open]")) return;
  if (e.key.toLowerCase() === "h" && !e.repeat) {
    watch(!document.body.classList.contains("watching"));
  } else if (e.key === "Escape") watch(false);
  else if (/^[1-5]$/.test(e.key) && !e.repeat) scene.strike(Number(e.key) - 1);
  else if (e.key === " " && (!e.target.closest("button") || document.body.classList.contains("watching"))) {
    e.preventDefault();
    if (!e.repeat) togglePlayback();
  } else if (e.key.toLowerCase() === "m" && !e.repeat) $("#speakerButton").click();
  else if (e.target !== volume && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    e.preventDefault();
    step(e.key === "ArrowRight" ? 1 : -1);
  }
});
