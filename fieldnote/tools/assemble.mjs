#!/usr/bin/env node
/**
 * Assembles Fieldnote's published page from fieldnote/src (src/ stays behind; what this writes is what gets published):
 *
 *   src/page.html          the shell: <head>, header, dialogs; <!-- @include sections/NN-name.html --> pulls in a section
 *   src/sections/*.html    one file per section of the page
 *   src/css/*.css          concatenated, in filename order, into css/fieldnote.css
 *
 *   node fieldnote/tools/assemble.mjs            assemble once → fieldnote/index.html, fieldnote/css/fieldnote.css
 *                                                (and fieldnote/404.html, from tools/404.html)
 *   node fieldnote/tools/assemble.mjs --watch    and again whenever src changes
 *
 * {{SITE_URL}} and {{VERSION}} are left for build.mjs at the repo root.
 */
import { promises as fs, watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(SITE, "src");
const INCLUDE_RE = /<!--\s*@include\s+([\w./-]+)\s*-->/g;

async function list(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await list(full)));
    else if (!e.name.startsWith(".")) out.push(full);
  }
  return out.sort();
}

// atomic write: a reader (the dev server, a parallel run) never sees half a file
async function write(file, text) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmp, text);
  await fs.rename(tmp, file);
}

async function include(html, stack = []) {
  let out = "";
  let last = 0;
  for (const m of html.matchAll(INCLUDE_RE)) {
    out += html.slice(last, m.index);
    last = m.index + m[0].length;
    const file = path.join(SRC, m[1]);
    if (stack.includes(file)) throw new Error(`include cycle: ${[...stack, file].join(" → ")}`);
    let text;
    try {
      text = await fs.readFile(file, "utf8");
    } catch {
      console.warn(`  ! missing include: ${m[1]}`);
      out += `<!-- missing: ${m[1]} -->`;
      continue;
    }
    out += await include(text.trimEnd(), [...stack, file]);
  }
  return out + html.slice(last);
}

// ── typesetting: a number is never left at the end of a line without its unit, nor a "Fig." or a "p." without its
// number. Runs over the text between tags (never inside <script>, <style>, <textarea>, <pre>, nor in attributes). ──
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
// and shortened, as the almanac, the tables and the readouts set them (May has no short form). A short month or a
// unit is tied only as a whole word after a figure: "Mar" in "March" or "Marsh", or an "s" that begins a word, is not.
const MON = "Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const UNITS = `hPa|mb|km|kn|knots|mph|mm|cm|m|h|s|°C|°F|°|gsm|degrees|days|hours|minutes|seconds|am|pm|GMT|BST|UTC|${MONTHS}|${MON}`;
const TIES = [
  [new RegExp(`(\\d)[ \\t\\n]+(${UNITS})(?![\\w])`, "g"), "$1&nbsp;$2"], // 1013.25 hPa, 10 knots, 7 h 18 m, 21 Dec
  [new RegExp(`\\b(${MONTHS}|${MON})[ \\t\\n]+(\\d{4})\\b`, "g"), "$1&nbsp;$2"], // December 2026, Mar 2027
  [/\b(Fig\.|Figs\.|p\.|pp\.|No\.|Issue|Issues|Force|force|Plate|plate)[ \t\n]+(?=\d)/g, "$1&nbsp;"], // Fig. 3, p. 014, Force 4
  [/\b(Dr|Mr|Mrs|Ms)[ \t\n]+(?=[A-Z])/g, "$1&nbsp;"], // Dr Amelia Fenwick
  [/[ \t\n]+(×|&times;)[ \t\n]+/g, "&nbsp;$1&nbsp;"], // 240 × 300 mm
];
const tie = (text) => TIES.reduce((t, [re, to]) => t.replace(re, to), text);
function typeset(html) {
  let out = "";
  let last = 0;
  let raw = null; // inside an element whose text is not prose
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>/g)) {
    const text = html.slice(last, m.index);
    out += raw ? text : tie(text);
    const tag = m[0];
    const name = /^<\/?([a-zA-Z]+)/.exec(tag)?.[1].toLowerCase();
    if (!raw && /^<(script|style|textarea|pre)\b/i.test(tag)) raw = name;
    else if (raw && tag.toLowerCase().startsWith(`</${raw}`)) raw = null;
    out += tag;
    last = m.index + tag.length;
  }
  return out + (raw ? html.slice(last) : tie(html.slice(last)));
}

async function assemble() {
  const started = Date.now();
  const page = typeset(await include(await fs.readFile(path.join(SRC, "page.html"), "utf8")));
  await write(path.join(SITE, "index.html"), page);
  // the magazine's own "not found" page (the root 404 sends /fieldnote/… paths to it)
  const lost = await fs.readFile(path.join(SITE, "tools", "404.html"), "utf8").catch(() => null);
  if (lost) await write(path.join(SITE, "404.html"), typeset(lost));

  const cssFiles = (await list(path.join(SRC, "css"))).filter((f) => f.endsWith(".css"));
  const css = (
    await Promise.all(cssFiles.map(async (f) => `/* ── ${path.basename(f)} ── */\n${(await fs.readFile(f, "utf8")).trim()}\n`))
  ).join("\n");
  await write(
    path.join(SITE, "css", "fieldnote.css"),
    `/* Fieldnote — assembled from fieldnote/src/css by fieldnote/tools/assemble.mjs; edit those files, not this one. */\n\n${css}`,
  );
  console.log(`✓ fieldnote: index.html, 404.html + css/fieldnote.css (${cssFiles.length} files) in ${Date.now() - started}ms`);
}

await assemble();

if (process.argv.includes("--watch")) {
  let timer;
  watch(SRC, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => assemble().catch((e) => console.error(e.message)), 60);
  });
  console.log("  watching fieldnote/src …");
}
