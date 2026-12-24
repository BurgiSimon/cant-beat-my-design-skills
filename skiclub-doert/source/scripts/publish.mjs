#!/usr/bin/env bun
/**
 * Builds the site for its place in the design repo and puts it into the folder above this one:
 *
 *   bun run publish
 *
 * The address of the copy stays open as {{SITE_URL}}, which the design repo's build.mjs fills in. The copy asks
 * search engines to stay away, for the club's own address is the one to find.
 */
import { execFileSync } from 'node:child_process'
import { cp, copyFile, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const SOURCE = resolve(import.meta.dirname, '..')
const SITE = resolve(SOURCE, '..')
const DIST = join(SOURCE, 'dist')
const KEEP = new Set(['README.md', 'source'])
const ADDRESS =
  process.argv[2] ?? 'https://burgisimon.github.io/cant-beat-my-design-skills/skiclub-doert/'

const env = { ...process.env, SITE_URL: ADDRESS, PREVIEW: '1' }
for (const script of ['build', 'check:dist']) {
  execFileSync('bun', ['run', script], { cwd: SOURCE, env, stdio: 'inherit' })
}

const edit = async (file, change) =>
  writeFile(join(DIST, file), change(await readFile(join(DIST, file), 'utf8')))
await edit('index.html', (html) => html.replaceAll(ADDRESS.replace(/\/$/, ''), '{{SITE_URL}}'))
// the 404 page of the whole repo sends lost addresses to this one, so its links are relative here
await edit('404.html', (html) =>
  html.replaceAll('href="/', 'href="./').replaceAll("url('/fonts/", "url('./fonts/"),
)
// only the ones at the root of a domain count
for (const file of ['robots.txt', 'sitemap.xml']) await rm(join(DIST, file))
await copyFile(join(SOURCE, 'node_modules/vue/LICENSE'), join(DIST, 'LICENSE-Vue.txt'))

for (const name of await readdir(SITE)) {
  if (!KEEP.has(name)) await rm(join(SITE, name), { recursive: true })
}
await cp(DIST, SITE, { recursive: true })
console.log(`✓ ${SITE} is up to date`)
