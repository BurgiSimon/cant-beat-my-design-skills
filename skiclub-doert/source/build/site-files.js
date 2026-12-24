// Everything around the page that is generated from src/data: head tags, calendar files, sitemap,
// robots.txt, manifest. In dev the same files are served on the fly.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { headTags, manifest, robots, sitemap } from './meta.js'
import { SITE_URL, buildDate } from './site.js'

const CONTENT_TYPES = {
  ics: 'text/calendar',
  xml: 'application/xml',
  txt: 'text/plain',
  webmanifest: 'application/manifest+json',
}

export function siteFiles() {
  let config
  let server

  // Not a static import: Vite would restart the dev server on every change to the agenda.
  const load = (file) =>
    server
      ? server.ssrLoadModule(`/${file}`)
      : import(pathToFileURL(resolve(config.root, file)).href)

  /** When one of the files was last changed (commit date), so a rebuild alone changes nothing. */
  function lastChange(...files) {
    try {
      const args = ['log', '-1', '--format=%cI', '--', ...files]
      const date = execFileSync('git', args, {
        cwd: config.root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      if (date) return new Date(date)
    } catch {
      // not a git checkout
    }
    return new Date(`${buildDate()}T00:00:00Z`)
  }

  async function generate() {
    const [{ club }, { events }, { buildCalendar }] = await Promise.all([
      load('src/data/club.js'),
      load('src/data/events.js'),
      load('src/utils/ics.js'),
    ])
    const stamp = lastChange('src/data/events.js', 'src/utils/ics.js', 'src/utils/place.js')
    return {
      'agenda.ics': buildCalendar(events, SITE_URL, { stamp }),
      // real files for browsers that cannot save a generated one (see downloadCalendar)
      ...Object.fromEntries(
        events.map((event) => [
          `agenda/${event.id}.ics`,
          buildCalendar([event], SITE_URL, { stamp }),
        ]),
      ),
      'manifest.webmanifest': JSON.stringify(manifest(club), null, 2),
      'robots.txt': robots(),
      'sitemap.xml': sitemap(lastChange('src', 'index.html', 'public')),
    }
  }

  return {
    name: 'skiclub:site-files',

    // the prerender build only wants the page itself
    apply: (_config, { isSsrBuild }) => !isSsrBuild,

    configResolved(resolved) {
      config = resolved
    },

    transformIndexHtml: {
      order: 'pre',
      async handler() {
        const [{ club, instagramUrl }, { events }] = await Promise.all([
          load('src/data/club.js'),
          load('src/data/events.js'),
        ])
        return headTags({ club, instagramUrl, events, today: buildDate() })
      },
    },

    async generateBundle() {
      for (const [fileName, source] of Object.entries(await generate())) {
        this.emitFile({ type: 'asset', fileName, source })
      }
    },

    configureServer(devServer) {
      server = devServer
      server.middlewares.use(async (request, response, next) => {
        const path = request.url.split('?')[0].slice(1)
        const type = CONTENT_TYPES[path.split('.').pop()]
        if (!type) return next()
        try {
          const content = (await generate())[path]
          if (content === undefined) return next()
          response.setHeader('Content-Type', `${type}; charset=utf-8`)
          response.end(content)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}
