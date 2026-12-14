#!/usr/bin/env node
// Run against the built site. Playwright is only used here and in the picker’s stills tool.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://localhost:4321/shortwave/";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
  // Sample the same audio bus that feeds the speakers, including the volume control.
  await page.addInitScript(() => {
    // Count notes within the input event, excluding the score scheduled between events.
    const oscillator = AudioContext.prototype.createOscillator;
    let voices = 0;
    AudioContext.prototype.createOscillator = function () {
      voices++;
      return oscillator.call(this);
    };
    for (const type of ["keydown", "pointerdown", "pointermove"]) {
      window.addEventListener(type, () => { voices = 0; }, true);
      window.addEventListener(type, () => { window.playedNotes = voices; });
    }
    const make = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      window.analyser = make.call(this);
      return window.analyser;
    };
    window.peak = () => {
      const samples = new Float32Array(1024);
      window.analyser.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    };
  });
  await page.goto(url);
  const sky = page.locator("#sky");
  const camera = page.locator(".camera");
  const weather = page.locator(".weather");
  await page.mouse.click(1040, 420);
  await page.keyboard.press("2");
  assert.equal(await page.evaluate(() => Boolean(window.analyser)), false);
  await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector(".camera")).transform).e < -1);
  assert.ok(await weather.isVisible());
  const dial = page.locator("#dial");
  const station = () => page.locator("h1").innerText();
  const click = selector => page.locator(selector).click();
  const expectSound = () => page.waitForFunction(() => window.peak() > .008, null, { timeout: 4000 });
  await click("#play");
  await expectSound();
  await page.keyboard.press("h");
  await page.locator("#play").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#view").getAttribute("aria-label"), "Show controls");
  await page.mouse.move(240, 400);
  await page.mouse.down();
  assert.ok(await page.evaluate(() => window.playedNotes > 0));
  await page.mouse.move(1160, 400);
  assert.ok(await page.evaluate(() => window.playedNotes > 0));
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.locator("#play").waitFor({ state: "visible" });
  for (const name of ["Desert Drift", "Pacific Haze", "Neon Rush", "Alpine Echo", "Night Orbit"]) {
    assert.equal(await station(), name);
    await page.waitForTimeout(900);
    await expectSound();
    await page.keyboard.press("5");
    assert.ok(await page.evaluate(() => window.playedNotes > 0));
    console.log(name, "audio peak", await page.evaluate(() => window.peak()));
    await click("#next");
  }
  await click("#speakerButton");
  await page.waitForFunction(() => window.peak() < .00001, null, { timeout: 3000 });
  await page.keyboard.press("m");
  await expectSound();
  await click("#play");
  await page.waitForFunction(() => window.analyser.context.state === "suspended");
  await sky.click({ position: { x: 830, y: 250 } });
  assert.equal(await page.evaluate(() => window.playedNotes), 0);
  const { x, y, width } = await dial.boundingBox();
  await page.mouse.move(x + width * .125, y + 20);
  await page.mouse.down();
  await page.mouse.move(x + width * .69, y + 20, { steps: 20 });
  assert.match(await page.locator("#preview").innerText(), /Alpine Echo/);
  await page.mouse.up();
  assert.equal(await dial.inputValue(), "101.6");
  await dial.press("ArrowRight");
  assert.equal(await station(), "Night Orbit");
  await dial.press("Home");
  assert.equal(await station(), "Desert Drift");
  await click("#favorite");
  await click("#browse");
  await click("#saved");
  assert.equal(await page.locator("li:visible").count(), 1);
  await click("#all");
  await click("li:nth-child(2) .preset");
  assert.equal(await station(), "Pacific Haze");
  await page.reload();
  assert.equal(await station(), "Pacific Haze");
  await click("#prev");
  assert.equal(await page.locator("#favorite").getAttribute("aria-pressed"), "true");
  await click("#about");
  await page.locator("#animate").uncheck();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("dialog:visible").count(), 0);
  await page.reload();
  assert.ok(await weather.isHidden());
  await page.mouse.move(1220, 220);
  assert.equal(await camera.evaluate(el => getComputedStyle(el).transform), "none");
  await click("#about");
  await page.locator("#animate").check();
  await page.keyboard.press("Escape");
  await weather.waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await weather.waitFor({ state: "hidden" });
  for (const [width, height] of [[320,568],[360,640],[390,844],[844,390],[768,1024],[1024,768],[1280,720],[1920,1080],[2560,1080]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    for (let i = 0; i < 5; i++) {
      const layout = await page.evaluate(() => {
        const bounds = selector => document.querySelector(selector).getBoundingClientRect();
        return document.documentElement.scrollWidth <= innerWidth &&
          bounds("header").bottom <= bounds("section").top &&
          bounds("#view").right <= innerWidth &&
          bounds("h1").right <= innerWidth &&
          bounds("section").bottom < bounds(".tuner").top &&
          bounds(".tuner").bottom <= innerHeight + 1;
      });
      assert.ok(layout, `${width}×${height} ${await station()}`);
      await page.keyboard.press("ArrowRight");
    }
  }
  await page.waitForTimeout(720);
  assert.equal(await page.locator(".landscapes").count(), 1);
  assert.deepEqual(errors, []);
  console.log("Shortwave checks passed.");
} finally {
  await browser.close();
}
