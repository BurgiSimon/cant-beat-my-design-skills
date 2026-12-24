#!/usr/bin/env node
/**
 * Zero-dependency static build for every site in this repo.
 *
 *   node build.mjs                  build into ./dist
 *   node build.mjs --out <dir>      build into another directory
 *   node build.mjs --serve [port]   build, serve on http://localhost:<port> (default 4321),
 *                                   rebuild on change and live-reload the browser
 *
 * What goes where:
 *   picker/      →  /             the picker: one card per site (picker/tools stays behind)
 *   src/         →  /mist/        the Mist site (its 404.html goes to the root: Pages has one per site)
 *   nelson-crm/  →  /nelson-crm/  the prebuilt Nelson CRM project, runtime files only
 *   asterpay/    →  /asterpay/    the AsterPay project, as written (no build step; its README and tools stay behind)
 *   vizen/       →  /vizen/       the Vizen project, the same way
 *   unorouter/   →  /unorouter/   the UnoRouter project, the same way
 *   offform/     →  /offform/     the OFFFORM project, the same way (its CREDITS stay behind too)
 *   oquro/       →  /oquro/       the OQURO project, the same way
 *   crestora/    →  /crestora/    the Crestora footer, the same way
 *   lansen/      →  /lansen/      the Lansen hero, the same way (its src/ is what lansen/tools/assemble.mjs assembles)
 *   meridian/    →  /meridian/    the Meridian footer, the same way (its src/ is what meridian/tools/assemble.mjs assembles);
 *                 its versions/ shows any of the three Meridians, or two of them with a slider between them
 *   meridian-refined/ → /meridian-refined/  Meridian after an anti-slop pass, the same way (its compare/ redirects
 *                 into /meridian/versions/)
 *   meridian-impeccable/ → /meridian-impeccable/  Meridian after an Impeccable pass, started again from meridian/, the same
 *                 way (its compare/ redirects likewise)
 *   fieldnote/   →  /fieldnote/   Fieldnote, the magazine behind Lifelike Heroes' Meadow cover, the same way (its src/ is
 *                 what fieldnote/tools/assemble.mjs assembles)
 *   loggia/      →  /loggia/      Loggia, a gallery that hangs five layered paintings in depth, the same way (its src/ is
 *                 what loggia/tools/assemble.mjs assembles)
 *   shortwave/   →  /shortwave/   Shortwave, an illustrated synthesizer radio, the same way
 *   wend/        →  /wend/        Wend, an airship line whose one route runs through seven layered paintings, the same way
 *                 (its src/ is what wend/tools/assemble.mjs assembles)
 *   elfwerk/     →  /elfwerk/    Elfwerk, a software studio in Solothurn: a flight over a real 3D model of the town, drawn as
 *                 pixel art, the same way, with versioned imports (see versionImports) and modulepreload links (see preloads)
 *                 (its de/ is the same page in German)
 *   chestene/    →  /chestene/   Chestene, a software-care studio in a barn above Kestenholz under a pixel view of the
 *                 village in four seasons, the same way, except that the relative imports in its JavaScript modules get
 *                 ?v={{VERSION}} (see versionImports), so a new deploy never mixes old and new scene modules
 *                 (its de/ is the same page in German)
 *   mausplatte/  →  /mausplatte/ Mausplatte, control systems and their security in a barn above Zermatt, under a pixel
 *                 view of the Matterhorn lit by the real sun, the same way as Chestene, and its pages name the modules
 *                 their script imports as modulepreload links (see preloads) (its de/ is the same page in German)
 *   skiclub/     →  /skiclub/    the redesign of the Skiclub Kestenholz site, prebuilt from its own repository (see
 *                 skiclub/tools/import.mjs), the same way; it asks search engines to stay away and is not in the sitemap,
 *                 for the club has a live site of its own
 *   skiclub-doert/ → /skiclub-doert/ the calmer version of it, made for the phone, the same way; its source is next to
 *                 the build, in skiclub-doert/source/
 * Mist used to live at the root, so each of its old page URLs gets a small redirect into /mist/.
 *
 * Mist pages live in src/pages/*.html and may include partials from src/partials with
 *   <!-- @include sections/pricing.html -->
 * CSS files in src/css are concatenated in filename order into css/styles.css.
 * src/js, src/assets and src/static are copied as-is (src/static → the root of Mist).
 *
 * Tokens replaced in pages and static text files:
 *   {{SITE_URL}}  absolute URL of the page's own site, without trailing slash (env SITE_URL, + /mist for Mist,
 *                 + /asterpay for AsterPay, + /vizen for Vizen, + /unorouter for UnoRouter, + /offform for OFFFORM,
 *                 + /oquro for OQURO, + /crestora for Crestora, + /lansen for Lansen, + /meridian for Meridian,
 *                 + /meridian-refined for the refined Meridian, + /meridian-impeccable for the Impeccable Meridian,
 *                 + /fieldnote for Fieldnote, + /loggia for Loggia, + /shortwave for Shortwave, + /wend for Wend,
 *                 + /elfwerk for Elfwerk, + /chestene for Chestene,
 *                 + /mausplatte for Mausplatte, + /skiclub for the Skiclub, + /skiclub-doert for its calmer version)
 *   {{BASE}}      URL path that site is served under, with trailing slash (env BASE_PATH, + mist/ for Mist)
 *   {{VERSION}}   content hash of that site's CSS + JS, for cache-busting
 *   {{YEAR}}      current year
 */
import { promises as fs, watch } from "node:fs";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");
const PICKER = path.join(ROOT, "picker");
const PICKER_PRIVATE = new Set(["tools"]); // kept in the repo, not published
const MIST = "mist"; // the folder Mist is published under
const NELSON = path.join(ROOT, "nelson-crm");
const NELSON_PUBLIC = ["index.html", "recreation.html", "assets", "fonts", "vendor"];
const ASTERPAY = path.join(ROOT, "asterpay");
const ASTERPAY_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const VIZEN = path.join(ROOT, "vizen");
const VIZEN_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const UNOROUTER = path.join(ROOT, "unorouter");
const UNOROUTER_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const OFFFORM = path.join(ROOT, "offform");
const OFFFORM_PRIVATE = new Set(["README.md", "CREDITS.md", "tools"]); // kept in the repo, not published
const OQURO = path.join(ROOT, "oquro");
const OQURO_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const CRESTORA = path.join(ROOT, "crestora");
const CRESTORA_PRIVATE = new Set(["README.md", "tools", "src"]); // kept in the repo, not published (src is what tools/pages.mjs assembles)
const LANSEN = path.join(ROOT, "lansen");
const LANSEN_PRIVATE = new Set(["README.md", "tools", "src"]); // kept in the repo, not published (src is what tools/assemble.mjs assembles)
const MERIDIAN = path.join(ROOT, "meridian");
const MERIDIAN_PRIVATE = new Set(["README.md", "tools", "src"]); // kept in the repo, not published (src is what tools/assemble.mjs assembles)
const MERIDIAN_REFINED = path.join(ROOT, "meridian-refined");
const MERIDIAN_REFINED_PRIVATE = new Set(["README.md", "CONTRACT.md", "tools", "src"]); // kept in the repo, not published
const MERIDIAN_IMPECCABLE = path.join(ROOT, "meridian-impeccable");
const MERIDIAN_IMPECCABLE_PRIVATE = new Set(["README.md", "PRODUCT.md", "DESIGN.md", ".impeccable", "tools", "src"]); // kept in the repo, not published
const FIELDNOTE = path.join(ROOT, "fieldnote");
const FIELDNOTE_PRIVATE = new Set(["README.md", "tools", "src"]); // kept in the repo, not published (src is what tools/assemble.mjs assembles)
const LOGGIA = path.join(ROOT, "loggia");
const LOGGIA_PRIVATE = new Set(["README.md", "tools", "src"]); // kept in the repo, not published (src is what tools/assemble.mjs assembles)
const SHORTWAVE = path.join(ROOT, "shortwave");
const SHORTWAVE_PRIVATE = new Set(["README.md", "tools"]);
const WEND = path.join(ROOT, "wend");
const WEND_PRIVATE = new Set(["README.md", "tools", "src"]); // kept in the repo, not published (src is what tools/assemble.mjs assembles)
const ELFWERK = path.join(ROOT, "elfwerk");
const ELFWERK_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const CHESTENE = path.join(ROOT, "chestene");
const CHESTENE_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const MAUSPLATTE = path.join(ROOT, "mausplatte");
const MAUSPLATTE_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const SKICLUB = path.join(ROOT, "skiclub");
const SKICLUB_PRIVATE = new Set(["README.md", "tools"]); // kept in the repo, not published
const SKICLUB_DOERT = path.join(ROOT, "skiclub-doert");
const SKICLUB_DOERT_PRIVATE = new Set(["README.md", "source"]); // kept in the repo, not published
// Sites with no build step, published as written under /<name>/ (their README and tools stay behind).
const PLAIN_SITES = [
  { dir: ASTERPAY, name: "asterpay", private: ASTERPAY_PRIVATE },
  { dir: VIZEN, name: "vizen", private: VIZEN_PRIVATE },
  { dir: UNOROUTER, name: "unorouter", private: UNOROUTER_PRIVATE },
  { dir: OFFFORM, name: "offform", private: OFFFORM_PRIVATE },
  { dir: OQURO, name: "oquro", private: OQURO_PRIVATE },
  { dir: CRESTORA, name: "crestora", private: CRESTORA_PRIVATE },
  { dir: LANSEN, name: "lansen", private: LANSEN_PRIVATE },
  { dir: MERIDIAN, name: "meridian", private: MERIDIAN_PRIVATE },
  { dir: MERIDIAN_REFINED, name: "meridian-refined", private: MERIDIAN_REFINED_PRIVATE },
  { dir: MERIDIAN_IMPECCABLE, name: "meridian-impeccable", private: MERIDIAN_IMPECCABLE_PRIVATE },
  { dir: FIELDNOTE, name: "fieldnote", private: FIELDNOTE_PRIVATE },
  { dir: LOGGIA, name: "loggia", private: LOGGIA_PRIVATE },
  { dir: SHORTWAVE, name: "shortwave", private: SHORTWAVE_PRIVATE },
  { dir: WEND, name: "wend", private: WEND_PRIVATE },
  { dir: ELFWERK, name: "elfwerk", private: ELFWERK_PRIVATE, versionImports: true, preload: true },
  { dir: CHESTENE, name: "chestene", private: CHESTENE_PRIVATE, versionImports: true },
  { dir: MAUSPLATTE, name: "mausplatte", private: MAUSPLATTE_PRIVATE, versionImports: true, preload: true },
  { dir: SKICLUB, name: "skiclub", private: SKICLUB_PRIVATE },
  { dir: SKICLUB_DOERT, name: "skiclub-doert", private: SKICLUB_DOERT_PRIVATE },
];

// For a site of ES modules (versionImports: true): every relative module specifier in its .js files, static
// (`from "./x.js"`, `import "./x.js"`) or dynamic (`import("./x.js")`), gets the site's version, as its pages' script
// tags do. Without it the browser may keep a cached module from the last deploy next to the new ones that import it.
const IMPORT_RE = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"'?#\s]+\.m?js)\2/g;
const versionImports = (code, version) => code.replace(IMPORT_RE, (_, lead, q, spec) => `${lead}${q}${spec}?v=${version}${q}`);

// For a site with preload: true: a modulepreload link, before the page's module script, for everything that script imports
// statically, at any depth. The browser then fetches those modules side by side and not one level after the other.
// Modules imported later (`import()`) and workers stay out.
const STATIC_RE = /^\s*(?:import|export)\b[^"';(]*["'](\.{1,2}\/[^"'?#\s]+\.m?js)["']/gm;
const SCRIPT_RE = /^([ \t]*)<script type="module" src="([^"?]+)(\?[^"]*)?"><\/script>/m;
async function preloads(html, page) {
  const tag = html.match(SCRIPT_RE);
  if (!tag) return html;
  const [line, indent, src, query = ""] = tag, dir = path.dirname(page), found = new Set();
  const follow = async (file) => {
    if (found.has(file)) return;
    found.add(file);
    for (const [, spec] of (await fs.readFile(file, "utf8")).matchAll(STATIC_RE)) await follow(path.join(path.dirname(file), spec));
  };
  await follow(path.join(dir, src));
  const links = [...found].slice(1).map((f) => `${indent}<link rel="modulepreload" href="${path.relative(dir, f).split(path.sep).join("/")}${query}" />\n`);
  return html.replace(line, () => links.join("") + line);
}

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  return i !== -1 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : fallback;
};

const SERVE = flag("--serve");
const PORT = Number(option("--serve", process.env.PORT || 4321));
const OUT = path.resolve(ROOT, option("--out", "dist"));

const basePath = (process.env.BASE_PATH || "").replace(/\/+$/, "");
const BASE = `${basePath.startsWith("/") || basePath === "" ? "" : "/"}${basePath}/`;
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");

const INCLUDE_RE = /<!--\s*@include\s+([\w./-]+)\s*-->/g;
const TEXT_EXT = new Set([".html", ".txt", ".xml", ".webmanifest", ".json", ".svg"]);

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(dir) {
  if (!(await exists(dir))) return [];
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(full)));
    else if (!entry.name.startsWith(".")) out.push(full);
  }
  return out.sort();
}

async function copyDir(from, to, transform) {
  for (const file of await listFiles(from)) {
    const dest = path.join(to, path.relative(from, file));
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (transform && TEXT_EXT.has(path.extname(file))) {
      await fs.writeFile(dest, transform(await fs.readFile(file, "utf8")));
    } else {
      await fs.copyFile(file, dest);
    }
  }
}

const warnings = [];

async function resolveIncludes(html, stack) {
  const parts = [];
  let last = 0;
  for (const match of html.matchAll(INCLUDE_RE)) {
    parts.push(html.slice(last, match.index));
    last = match.index + match[0].length;
    const rel = match[1];
    const file = path.join(SRC, "partials", rel);
    if (stack.includes(file)) throw new Error(`Include cycle: ${[...stack, file].join(" → ")}`);
    if (!(await exists(file))) {
      warnings.push(`missing partial: ${rel}`);
      parts.push(`<!-- missing partial: ${rel} -->`);
      continue;
    }
    const content = await fs.readFile(file, "utf8");
    parts.push(await resolveIncludes(content.trimEnd(), [...stack, file]));
  }
  parts.push(html.slice(last));
  return parts.join("");
}

/** Conservative CSS minify: drop comments (keeps /*! banners) and indentation/blank lines.
 *  String contents are left untouched; whitespace inside values is never collapsed. */
function minifyCss(input) {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"' || c === "'") {
      const start = i;
      for (i++; i < input.length && input[i] !== c; i++) if (input[i] === "\\") i++;
      out += input.slice(start, i + 1);
    } else if (c === "/" && input[i + 1] === "*") {
      const end = input.indexOf("*/", i + 2);
      const stop = end === -1 ? input.length : end + 2;
      if (input[i + 2] === "!") out += input.slice(i, stop);
      i = stop - 1;
    } else out += c;
  }
  return out
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function replaceTokens(text, tokens) {
  return text.replace(/\{\{(SITE_URL|BASE|VERSION|YEAR)\}\}/g, (_, key) => tokens[key]);
}

const LIVE_RELOAD = `<script>(()=>{const s=new EventSource("/__livereload");s.onmessage=()=>location.reload();})();</script>`;

const hashOf = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 10);
const withLiveReload = (html) => (SERVE ? html.replace("</body>", `${LIVE_RELOAD}\n</body>`) : html);

async function build() {
  const started = Date.now();
  warnings.length = 0;
  await fs.rm(OUT, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });
  const YEAR = String(new Date().getFullYear());

  // ── The picker, at the root ──
  const pickerFiles = (await listFiles(PICKER)).filter((f) => !PICKER_PRIVATE.has(path.relative(PICKER, f).split(path.sep)[0]));
  const pickerCode = (
    await Promise.all(pickerFiles.filter((f) => /\.(css|js)$/.test(f)).map((f) => fs.readFile(f, "utf8")))
  ).join("\n");
  const pickerTokens = { SITE_URL, BASE, VERSION: hashOf(pickerCode), YEAR };
  for (const file of pickerFiles) {
    const dest = path.join(OUT, path.relative(PICKER, file));
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (file.endsWith(".html")) await fs.writeFile(dest, withLiveReload(replaceTokens(await fs.readFile(file, "utf8"), pickerTokens)));
    else await fs.copyFile(file, dest);
  }

  // ── Mist, under /mist/ ──
  const MIST_OUT = path.join(OUT, MIST);
  const MIST_URL = `${SITE_URL}/${MIST}`;

  // CSS bundle
  const cssFiles = (await listFiles(path.join(SRC, "css"))).filter((f) => f.endsWith(".css"));
  const cssChunks = await Promise.all(
    cssFiles.map(async (f) => `/* ── ${path.basename(f)} ── */\n${(await fs.readFile(f, "utf8")).trim()}\n`)
  );
  const bundle = `/*! Mist — built ${new Date().toISOString().slice(0, 10)} */\n${cssChunks.join("\n")}`;
  const css = SERVE ? bundle : minifyCss(bundle);
  await fs.mkdir(path.join(MIST_OUT, "css"), { recursive: true });
  await fs.writeFile(path.join(MIST_OUT, "css", "styles.css"), css);

  // JS, assets, static
  const jsFiles = await listFiles(path.join(SRC, "js"));
  const jsSource = (await Promise.all(jsFiles.map((f) => fs.readFile(f, "utf8")))).join("\n");
  const tokens = { SITE_URL: MIST_URL, BASE: `${BASE}${MIST}/`, VERSION: hashOf(css + jsSource), YEAR };

  await copyDir(path.join(SRC, "js"), path.join(MIST_OUT, "js"));
  await copyDir(path.join(SRC, "assets"), path.join(MIST_OUT, "assets"));
  await copyDir(path.join(SRC, "static"), MIST_OUT, (text) => replaceTokens(text, tokens));

  // Pages. The 404 page answers for the whole site, so it goes to the root; its <base> points it back into Mist.
  const pages = (await listFiles(path.join(SRC, "pages"))).filter((f) => f.endsWith(".html"));
  for (const page of pages) {
    const name = path.basename(page);
    const html = replaceTokens(await resolveIncludes(await fs.readFile(page, "utf8"), [page]), tokens);
    await fs.writeFile(path.join(name === "404.html" ? OUT : MIST_OUT, name), withLiveReload(html));
  }

  // Mist's old URLs at the root (the root is the picker now) move on to the same page in /mist/, query and hash
  // included (signup.html?plan=team).
  for (const name of pages.map((p) => path.basename(p)).filter((n) => n !== "index.html" && n !== "404.html")) {
    const to = `${MIST}/${name}`;
    await fs.writeFile(
      path.join(OUT, name),
      `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8" />\n  <title>Moved — Mist</title>\n` +
        `  <meta name="robots" content="noindex" />\n  <link rel="canonical" href="${MIST_URL}/${name}" />\n` +
        `  <script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>\n` +
        `  <meta http-equiv="refresh" content="0; url=${to}" />\n</head>\n` +
        `<body><p>This page has moved to <a href="${to}">${to}</a>.</p></body>\n</html>\n`
    );
  }

  // ── Nelson CRM, under /nelson-crm/ ──
  // A separate, prebuilt project (see nelson-crm/README.md) published as-is. Only its runtime files are copied;
  // its sources stay in the repo.
  for (const item of NELSON_PUBLIC) {
    const from = path.join(NELSON, item);
    if (!(await exists(from))) continue;
    const to = path.join(OUT, "nelson-crm", item);
    if ((await fs.stat(from)).isDirectory()) await copyDir(from, to);
    else {
      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.copyFile(from, to);
    }
  }

  // ── AsterPay, Vizen, UnoRouter, OFFFORM, OQURO, Crestora, Lansen, Meridian, Fieldnote, Loggia, Shortwave, Wend, Elfwerk, Chestene, Mausplatte and both of the Skiclub, each under /<name>/ ──
  // Plain files, published as they are; their pages get the tokens, with a version hash of their own CSS and JS.
  for (const site of PLAIN_SITES) {
    const files = (await listFiles(site.dir)).filter((f) => !site.private.has(path.relative(site.dir, f).split(path.sep)[0]));
    const code = (
      await Promise.all(files.filter((f) => /\.(css|js)$/.test(f) && !f.includes(`${path.sep}vendor${path.sep}`)).map((f) => fs.readFile(f, "utf8")))
    ).join("\n");
    const tokens = { SITE_URL: `${SITE_URL}/${site.name}`, BASE: `${BASE}${site.name}/`, VERSION: hashOf(code), YEAR };
    for (const file of files) {
      const dest = path.join(OUT, site.name, path.relative(site.dir, file));
      await fs.mkdir(path.dirname(dest), { recursive: true });
      if (file.endsWith(".html")) {
        const html = await fs.readFile(file, "utf8");
        await fs.writeFile(dest, withLiveReload(replaceTokens(site.preload ? await preloads(html, file) : html, tokens)));
      } else if (TEXT_EXT.has(path.extname(file))) await fs.writeFile(dest, replaceTokens(await fs.readFile(file, "utf8"), tokens));
      else if (site.versionImports && /\.m?js$/.test(file)) await fs.writeFile(dest, versionImports(await fs.readFile(file, "utf8"), tokens.VERSION));
      else await fs.copyFile(file, dest);
    }
  }

  // Sitemap + robots
  const today = new Date().toISOString().slice(0, 10);
  const crestoraPages = (await listFiles(CRESTORA))
    .map((f) => path.relative(CRESTORA, f).split(path.sep).join("/"))
    .filter((r) => r.endsWith(".html") && r !== "index.html" && !CRESTORA_PRIVATE.has(r.split("/")[0]))
    .sort();
  const urls = [
    `${SITE_URL}/`,
    ...pages
      .map((p) => path.basename(p))
      .filter((name) => name !== "404.html")
      .map((name) => (name === "index.html" ? `${MIST_URL}/` : `${MIST_URL}/${name}`)),
    `${SITE_URL}/nelson-crm/`,
    `${SITE_URL}/nelson-crm/recreation.html`,
    `${SITE_URL}/asterpay/`,
    `${SITE_URL}/vizen/`,
    `${SITE_URL}/unorouter/`,
    `${SITE_URL}/offform/`,
    `${SITE_URL}/oquro/`,
    `${SITE_URL}/crestora/`,
    ...crestoraPages.map((r) => `${SITE_URL}/crestora/${r}`),
    `${SITE_URL}/lansen/`,
    `${SITE_URL}/meridian/`,
    `${SITE_URL}/meridian/versions/`,
    `${SITE_URL}/meridian-refined/`,
    `${SITE_URL}/meridian-impeccable/`,
    `${SITE_URL}/fieldnote/`,
    `${SITE_URL}/loggia/`,
    `${SITE_URL}/shortwave/`,
    `${SITE_URL}/wend/`,
    `${SITE_URL}/elfwerk/`,
    `${SITE_URL}/elfwerk/de/`,
    `${SITE_URL}/chestene/`,
    `${SITE_URL}/chestene/de/`,
    `${SITE_URL}/mausplatte/`,
    `${SITE_URL}/mausplatte/de/`,
    // not /skiclub/ and /skiclub-doert/: they ask search engines to stay away (see skiclub/README.md)
  ];
  const sitemap =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join("\n") +
    `\n</urlset>\n`;
  await fs.writeFile(path.join(OUT, "sitemap.xml"), sitemap);
  await fs.writeFile(path.join(OUT, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  await fs.writeFile(path.join(OUT, ".nojekyll"), "");

  for (const w of warnings) console.warn(`  ⚠ ${w}`);
  console.log(`✓ built the picker, ${pages.length} Mist pages, Nelson, AsterPay, Vizen, UnoRouter, OFFFORM, OQURO, Crestora, Lansen, Meridian, the refined Meridian, the Impeccable Meridian, Fieldnote, Loggia, Shortwave, Wend, Elfwerk, Chestene, Mausplatte, the Skiclub and its calmer version → ${path.relative(ROOT, OUT) || OUT} in ${Date.now() - started}ms`);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".avif": "image/avif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ics": "text/calendar; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

function serve() {
  const clients = new Set();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/__livereload") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      res.write(": connected\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    let file = path.join(OUT, decodeURIComponent(url.pathname));
    if (!file.startsWith(OUT)) return res.writeHead(403).end();
    if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
    // stat can lose a race with a rebuild that just removed the file; treat that as "not a directory"
    else if ((await fs.stat(file).catch(() => null))?.isDirectory()) {
      res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end(); // as Pages does: /mist → /mist/
      return;
    }
    let status = 200;
    if (!(await exists(file))) {
      status = 404;
      file = path.join(OUT, "404.html");
    }
    // a request can land while dist/ is being rebuilt: answer it, don't fall over
    let body;
    try {
      body = await fs.readFile(file);
    } catch {
      res.writeHead(503, { "Content-Type": "text/plain", "Retry-After": "1", "Cache-Control": "no-store" }).end("Rebuilding, try again.");
      return;
    }
    res.writeHead(status, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  });
  server.listen(PORT, () => console.log(`→ serving ${path.relative(ROOT, OUT)} on http://localhost:${PORT}`));

  let timer;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await build();
        for (const c of clients) c.write("data: reload\n\n");
      } catch (err) {
        console.error(err);
      }
    }, 120);
  };
  watch(SRC, { recursive: true }, rebuild);
  watch(PICKER, { recursive: true }, rebuild);
  for (const site of PLAIN_SITES) watch(site.dir, { recursive: true }, rebuild);
}

await build();
if (SERVE) serve();
