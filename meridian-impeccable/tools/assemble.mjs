#!/usr/bin/env node
/**
 * Assembles the impeccable Meridian page from meridian-impeccable/src (src/ stays behind; what this writes is what gets published):
 *
 *   src/page.html          the shell: <head>, header, dialogs; <!-- @include sections/NN-name.html --> pulls in a section
 *   src/sections/*.html    one file per section of the page
 *   src/css/*.css          concatenated, in filename order, into css/meridian.css
 *
 *   node meridian-impeccable/tools/assemble.mjs            assemble once → meridian-impeccable/index.html, meridian-impeccable/css/meridian.css
 *   node meridian-impeccable/tools/assemble.mjs --watch    and again whenever src changes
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

async function assemble() {
  const started = Date.now();
  const page = await include(await fs.readFile(path.join(SRC, "page.html"), "utf8"));
  await write(path.join(SITE, "index.html"), page);

  const cssFiles = (await list(path.join(SRC, "css"))).filter((f) => f.endsWith(".css"));
  const css = (
    await Promise.all(cssFiles.map(async (f) => `/* ── ${path.basename(f)} ── */\n${(await fs.readFile(f, "utf8")).trim()}\n`))
  ).join("\n");
  await write(
    path.join(SITE, "css", "meridian.css"),
    `/* Meridian — assembled from meridian-impeccable/src/css by meridian-impeccable/tools/assemble.mjs; edit those files, not this one. */\n\n${css}`,
  );
  console.log(`✓ meridian: index.html + css/meridian.css (${cssFiles.length} files) in ${Date.now() - started}ms`);
}

await assemble();

if (process.argv.includes("--watch")) {
  let timer;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => assemble().catch((e) => console.error(e.message)), 60);
  };
  watch(SRC, { recursive: true }, rebuild);
  // A file saved by rename (editors' atomic saves, sed -i) can drop out of a recursive fs.watch on Linux, and its later
  // edits go unseen. A once-a-second look at every file's size and mtime catches whatever the watcher misses.
  const stamp = async () =>
    (await Promise.all((await list(SRC)).map((f) => fs.stat(f).then((s) => `${f}:${s.size}:${s.mtimeMs}`, () => f)))).join("|");
  let last = await stamp();
  setInterval(async () => {
    const now = await stamp();
    if (now !== last) (last = now), rebuild();
  }, 1000);
  console.log("  watching meridian/src …");
}
