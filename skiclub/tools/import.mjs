#!/usr/bin/env node
/**
 * Brings a build of the Skiclub Kestenholz site into this folder.
 *
 *   node skiclub/tools/import.mjs <checkout of BurgiSimon/skiclubWOW> [address]
 *
 * The site's source lives in its own repository, where `main` is the club's live site; what is here is only a look at
 * the redesign. The tool takes the last commit of whatever branch the checkout is on, builds a copy of it for the
 * address it gets here (its calendar files and link previews carry it), runs that project's own check over the
 * result, and replaces everything in this folder but the README and tools/. The checkout itself is left alone.
 * It needs Bun, and `bun install` run in the checkout.
 *
 * What is changed on the way:
 *   index.html      its address becomes {{SITE_URL}}, which build.mjs fills in, and it asks search engines to stay
 *                   away: the club's own address is the one to find
 *   404.html        root links become relative ones (the 404 page of the whole repo sends lost addresses here)
 *   the agenda      its menu to subscribe says that this copy's calendar is not kept up to date, for nothing here does
 *   robots.txt, sitemap.xml   left out: only the ones at the root of a domain count
 *   fonts/, LICENSE-Vue.txt   the licences of the site's three typefaces and of Vue, which is in its scripts
 */
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KEEP = new Set(["README.md", "tools"]);
const NEXT = `${SITE}.next`; // the new build waits here until it is complete
const [checkout, at = "https://burgisimon.github.io/cant-beat-my-design-skills/skiclub/"] = process.argv.slice(2);
if (!checkout) throw new Error("Which checkout? node skiclub/tools/import.mjs <checkout of BurgiSimon/skiclubWOW>");
const from = path.resolve(checkout);
const address = at.replace(/\/*$/, "/");
const git = (...args) => execFileSync("git", ["-C", from, ...args], { encoding: "utf8" }).trim();

/** Replaces `what` (it has to be there) everywhere in `text`. */
const swap = (text, what, by) => {
  if (!text.includes(what)) throw new Error(`Not found, has the site changed? ${what}`);
  return text.replaceAll(what, by);
};
const edit = async (file, change) => fs.writeFile(file, change(await fs.readFile(file, "utf8")));

if (git("status", "--porcelain")) console.warn("! The checkout has changes that are not committed. They are not in this build.");
process.on("SIGINT", () => {}); // Ctrl-C ends the build that is running, and with it, after tidying up, this

// A clone, not a plain copy: the site dates its calendar entries by the commit that last changed them.
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "skiclub-"));
const work = path.join(tmp, "site");
try {
  execFileSync("git", ["clone", "--quiet", from, work], { stdio: "inherit" });
  await fs.symlink(path.join(from, "node_modules"), path.join(work, "node_modules"));
  await edit(path.join(work, "build", "site.js"), (js) => {
    const line = /^export const SITE_URL = .*$/m;
    if (!line.test(js)) throw new Error("build/site.js: no SITE_URL");
    return js.replace(line, () => `export const SITE_URL = ${JSON.stringify(address)}`);
  });
  await edit(path.join(work, "src", "sections", "EventsSection.vue"), (vue) =>
    swap(vue, "Neue Daten erscheinen danach von selbst in deinem Kalender.", "Das ist eine Vorschau der neuen Seite: Dieser Kalender wird nicht nachgeführt."));
  for (const script of ["build", "check:dist"]) execFileSync("bun", ["run", script], { cwd: work, stdio: "inherit" });

  const dist = path.join(work, "dist");
  await edit(path.join(dist, "index.html"), (html) =>
    swap(swap(html, address.replace(/\/$/, ""), "{{SITE_URL}}"), 'name="robots" content="max-image-preview:large"', 'name="robots" content="noindex"'));
  await edit(path.join(dist, "404.html"), (html) => swap(swap(html, 'href="/', 'href="./'), "url('/fonts/", "url('./fonts/"));
  for (const name of ["robots.txt", "sitemap.xml"]) await fs.rm(path.join(dist, name));
  for (const [name, pkg] of [["Archivo", "@fontsource-variable/archivo"], ["Doto", "@fontsource-variable/doto"], ["Gochi-Hand", "@fontsource/gochi-hand"]]) {
    await fs.copyFile(path.join(from, "node_modules", pkg, "LICENSE"), path.join(dist, "fonts", `OFL-${name}.txt`));
  }

  await fs.copyFile(path.join(from, "node_modules", "vue", "LICENSE"), path.join(dist, "LICENSE-Vue.txt"));

  await fs.rm(NEXT, { recursive: true, force: true });
  await fs.cp(dist, NEXT, { recursive: true });
  for (const name of await fs.readdir(SITE)) if (!KEEP.has(name)) await fs.rm(path.join(SITE, name), { recursive: true });
  for (const name of await fs.readdir(NEXT)) await fs.rename(path.join(NEXT, name), path.join(SITE, name));
  const source = { repository: "BurgiSimon/skiclubWOW", branch: git("branch", "--show-current") || "(none)", commit: git("rev-parse", "HEAD") };
  await fs.writeFile(path.join(SITE, "tools", "source.json"), `${JSON.stringify(source, null, 2)}\n`);
  console.log(`✓ skiclub/ is now ${source.branch} at ${source.commit.slice(0, 7)}`);
} finally {
  for (const dir of [tmp, NEXT]) await fs.rm(dir, { recursive: true, force: true });
}
