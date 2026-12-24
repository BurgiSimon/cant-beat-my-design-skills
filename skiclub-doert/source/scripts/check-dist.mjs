// Looks at the finished build in dist/ the way a visitor, a search engine and a calendar app would.
//   bun run build && bun run check:dist
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, posix, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { publicEvents } from '../build/meta.js'
import { SITE_URL, THEME_COLOR } from '../build/site.js'
import { club, instagramUrl, navLinks } from '../src/data/club.js'
import { events, pendingEvents } from '../src/data/events.js'
import { parseCalendar } from './parse-ics.mjs'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))

/** gzip kB a visitor may at most load for the page itself. Raise only with a good reason. */
const BUDGET = { 'index.html': 40, css: 9, js: 55 }

const problems = []
const check = (ok, message) => ok || problems.push(message)
const read = (file) => readFileSync(join(DIST, file), 'utf8')
const attempt = (name, fn) => {
  try {
    fn()
  } catch (error) {
    problems.push(`${name}: ${error.message}`)
  }
}

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/index.html is missing – run `bun run build` first')
  process.exit(1)
}

const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(DIST, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
const known = new Set(files)
const decode = (text) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

/* --- the page --- */

const html = read('index.html')
const buildDay = /<div id="app" data-now="(\d{4}-\d{2}-\d{2})">/.exec(html)?.[1]
check(buildDay, 'index.html is not prerendered (no data-now on #app)')

const body = html.slice(html.indexOf('<body'))
const markup = body.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
const text = decode(markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(
  /\s+/g,
  ' ',
)
for (const content of [
  club.name,
  `${club.members} Kollegen`,
  ...events.map((event) => event.title),
  ...pendingEvents.map((event) => event.title),
]) {
  check(text.includes(content), `index.html: «${content}» is not readable without JavaScript`)
}
check((markup.match(/<h1[\s>]/g) ?? []).length === 1, 'index.html: there must be exactly one <h1>')
check(!instagramUrl || markup.includes(`href="${instagramUrl}"`), 'index.html: no Instagram link')

const ids = [...markup.matchAll(/<[a-z][^>]*?\sid="([^"]+)"/gi)].map((match) => match[1])
for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) {
  problems.push(`index.html: id="${id}" is used more than once`)
}
for (const { id } of navLinks) check(ids.includes(id), `navigation: there is no section #${id}`)
for (const [, id] of markup.matchAll(/href="#([^"]+)"/g)) {
  check(ids.includes(id), `index.html: link to #${id} leads nowhere`)
}
for (const [tag] of markup.matchAll(/<img\b[^>]*>/g)) {
  check(/\salt(=|\s|>)/.test(tag), `index.html: image without alt: ${tag.slice(0, 120)}`)
}

/* --- everything that is referenced exists, nothing comes from elsewhere --- */

function mustExist(url, from) {
  const path = decode(url).split(/[?#]/)[0]
  if (!path || path === './' || path.startsWith('data:')) return
  if (/^(https?:)?\/\//.test(path)) {
    problems.push(`${from}: loads something from another server: ${path}`)
    return
  }
  const file = posix.normalize(posix.join(posix.dirname(from), decodeURI(path)))
  check(known.has(file), `${from}: ${path} does not exist`)
}

for (const [, tag, attrs] of html.matchAll(
  /<(img|source|video|audio|script|link|use|image)\b([^>]*)>/g,
)) {
  const attr = (name) => new RegExp(`\\s${name}="([^"]*)"`).exec(attrs)?.[1]
  if (tag === 'link' && attr('rel') === 'canonical') continue
  for (const name of ['src', 'poster', ...(tag === 'link' ? ['href'] : [])]) {
    if (attr(name)) mustExist(attr(name), 'index.html')
  }
  for (const candidate of attr('srcset')?.split(/,\s+/) ?? []) {
    mustExist(candidate.trim().split(/\s/)[0], 'index.html')
  }
}
for (const [, , path] of html.matchAll(/url\((&quot;|["']?)(.*?)\1\)/g))
  mustExist(path, 'index.html')

for (const file of files.filter((name) => name.endsWith('.css'))) {
  for (const [, , path] of read(file).matchAll(/url\((["']?)(.*?)\1\)/g)) {
    if (!path.startsWith('#')) mustExist(path, file)
  }
}
for (const file of files.filter((name) => name.endsWith('.js'))) {
  const code = read(file)
  // media is written relative to the page (see renderBuiltUrl in vite.config.js) …
  for (const [path] of code.matchAll(/\.\/assets\/[\w.-]+\.\w+/g)) mustExist(path, 'index.html')
  // … chunks relative to each other
  for (const [, path] of code.matchAll(/(?:from|import)\s*\(?\s*["'`](\.\/[\w.-]+\.js)["'`]/g)) {
    mustExist(path, file)
  }
}

for (const file of files.filter((name) => /\.(html|js|css|ics|xml|txt|webmanifest)$/.test(name))) {
  const leak = /localhost|127\.0\.0\.1|file:\/\/\/|\/@fs\/|\/home\/\w+\//.exec(read(file))
  check(!leak, `${file}: contains «${leak?.[0]}»`)
}

/* --- head --- */

const property = (name) =>
  decode(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(html)?.[1] ?? '')
check(html.includes(`<link rel="canonical" href="${SITE_URL}">`), 'canonical link is wrong')
check(property('og:url') === SITE_URL, 'og:url is wrong')
check(property('theme-color') === THEME_COLOR, 'theme-color is wrong')
check(property('description').includes(club.name), 'description is missing')
check(known.has(property('og:image').replace(SITE_URL, '')), 'og:image does not exist')
check((html.match(/<title>/g) ?? []).length === 1, 'there must be exactly one <title>')

attempt('structured data', () => {
  const json = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
  check(json, 'structured data is missing')
  const graph = JSON.parse(json[1])['@graph']
  check(graph[0]['@type'] === 'SportsOrganization', 'structured data: no organisation')
  check(known.has(graph[0].logo.replace(SITE_URL, '')), 'structured data: logo does not exist')
  const listed = graph.filter((node) => node['@type'] === 'Event')
  const expected = publicEvents(events, buildDay).length
  check(
    listed.length === expected,
    `structured data: ${listed.length} events instead of ${expected}`,
  )
  // the same links are in the calendar files
  for (const { name, url } of listed) {
    check(ids.includes(url.split('#')[1]), `structured data: ${url} leads nowhere (${name})`)
  }
})

/* --- files next to the page --- */

attempt('agenda.ics', () => {
  const calendar = parseCalendar(read('agenda.ics'))
  check(calendar.events.length === events.length, 'agenda.ics: not every event is in there')
})
for (const { id } of events) {
  attempt(`agenda/${id}.ics`, () => {
    check(
      parseCalendar(read(`agenda/${id}.ics`)).events.length === 1,
      `agenda/${id}.ics: not 1 event`,
    )
  })
}

attempt('manifest.webmanifest', () => {
  const { icons } = JSON.parse(read('manifest.webmanifest'))
  for (const { src, sizes } of icons) {
    const png = readFileSync(join(DIST, src))
    const real = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`
    check(real === sizes, `manifest.webmanifest: ${src} is ${real}, not ${sizes}`)
  }
})

attempt('sitemap.xml / robots.txt', () => {
  check(read('sitemap.xml').includes(`<loc>${SITE_URL}</loc>`), 'sitemap.xml: page is missing')
  check(read('robots.txt').includes(`Sitemap: ${SITE_URL}sitemap.xml`), 'robots.txt: no sitemap')
})

attempt('404.html', () => {
  // it is served from any depth, so everything has to start at the root or be inline
  const page = read('404.html')
  for (const [, url] of page.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    check(/^(\/(?!\/)|#|data:)/.test(url), `404.html: ${url} breaks on deeper addresses`)
  }
  for (const [, url] of page.matchAll(/url\('([^']*)'\)/g)) {
    check(url.startsWith('/') && known.has(url.slice(1)), `404.html: ${url} does not exist`)
  }
})

/* --- weight --- */

const gzip = (names) =>
  names.reduce(
    (sum, name) => sum + gzipSync(readFileSync(join(DIST, name)), { level: 9 }).length,
    0,
  )
const linked = (pattern) => [...html.matchAll(pattern)].map((match) => match[1].slice(2))
const weights = {
  'index.html': gzip(['index.html']),
  css: gzip(
    linked(/<link rel="stylesheet"[^>]*href="(\.\/[^"]+)"/g).filter((name) => known.has(name)),
  ),
  js: gzip(linked(/(?:src|href)="(\.\/assets\/[^"]+\.js)"/g).filter((name) => known.has(name))),
}
for (const [part, bytes] of Object.entries(weights)) {
  const kB = (bytes / 1000).toFixed(1)
  console.log(`${part.padEnd(12)} ${kB.padStart(6)} kB gzip (budget ${BUDGET[part]})`)
  check(
    bytes <= BUDGET[part] * 1000,
    `${part}: ${kB} kB gzip is over the budget of ${BUDGET[part]} kB`,
  )
}

if (problems.length) {
  const list = new Set(problems)
  console.error(`\n${list.size} problem(s) in dist/:`)
  for (const problem of list) console.error(`  ✗ ${problem}`)
  process.exit(1)
}
console.log(`dist/ is fine: ${files.length} files, prerendered as of ${buildDay}`)
