#!/usr/bin/env node
// With the dev server running, capture the radio at rest for link previews.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
  await page.goto(process.argv[2] || "http://localhost:4321/shortwave/");
  await page.evaluate(() => Promise.all([document.fonts.ready, document.querySelector(".print img").decode()]));
  await page.addStyleTag({ content: "nav, .utility { visibility: hidden }" });
  await page.screenshot({ path: fileURLToPath(new URL("../assets/og.jpg", import.meta.url)), quality: 88 });
} finally {
  await browser.close();
}
