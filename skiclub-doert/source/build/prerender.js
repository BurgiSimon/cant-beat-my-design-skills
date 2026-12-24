// Writes the rendered page into index.html, so visitors (and search engines, link previews, readers
// without JavaScript) get the content with the first response. The browser then hydrates it.
//
// How: once the client bundle is ready, the same Vite config builds src/entry-server.js for Node,
// which renders the app to a string. Photos are not converted twice – vite-imagetools finds every
// variant in its cache – and both builds name their assets by content hash, so the URLs match.
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import { buildDate } from './site.js'

const ENTRY = 'src/entry-server.js'
const MOUNT_POINT = '<div id="app"></div>'

async function renderPage(config, today) {
  // Inside node_modules, so that the server bundle finds `vue`.
  const cache = resolve(config.root, 'node_modules/.cache')
  await mkdir(cache, { recursive: true })
  const outDir = await mkdtemp(join(cache, 'prerender-'))
  try {
    await build({
      root: config.root,
      configFile: config.configFile,
      mode: config.mode,
      logLevel: 'warn',
      build: {
        ssr: ENTRY,
        outDir,
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: true, // so an error names the real source file
      },
    })
    process.setSourceMapsEnabled?.(true)
    globalThis.__BUILD_DATE__ = today // read by src/composables/useNow.js
    const entry = join(outDir, `${basename(ENTRY, extname(ENTRY))}.js`)
    const { render } = await import(pathToFileURL(entry).href)
    return await render()
  } finally {
    await rm(outDir, { recursive: true, force: true })
  }
}

/** Puts teleported content where Vue looks for it when hydrating: first thing in the target. */
function insertTeleports(html, teleports) {
  for (const [target, content] of Object.entries(teleports)) {
    const opening =
      target === 'body'
        ? /<body[^>]*>/
        : /^#[\w-]+$/.test(target) && new RegExp(`<[a-z][^>]*\\sid="${target.slice(1)}"[^>]*>`)
    if (!opening || !opening.test(html)) {
      throw new Error(`<Teleport to="${target}"> has no target in index.html`)
    }
    html = html.replace(opening, (tag) => tag + content)
  }
  return html
}

/** Every built file the markup points to must exist – else images would swap or break. */
function missingAssets(html, bundle, assetsDir) {
  const urls = html.match(new RegExp(`\\./${assetsDir}/[^\\s"'(),&<>]+`, 'g')) ?? []
  return [...new Set(urls)].filter((url) => !(decodeURI(url).slice(2) in bundle))
}

export function prerender() {
  let config

  return {
    name: 'skiclub:prerender',
    apply: (_config, { command, isSsrBuild }) => command === 'build' && !isSsrBuild,

    configResolved(resolved) {
      config = resolved
    },

    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        if (!html.includes(MOUNT_POINT)) {
          throw new Error(`Prerendering: ${MOUNT_POINT} not found in index.html`)
        }

        const today = buildDate()
        let page
        try {
          page = await renderPage(config, today)
        } catch (error) {
          const message =
            `Prerendering failed: ${error.message}\n` +
            'Browser APIs (window, document …) belong in onMounted() or event handlers.'
          // the stack of this wrapper leads nowhere useful, only the message counts
          throw Object.assign(new Error(message, { cause: error }), { stack: '' })
        }
        if (!page.html.includes('<main')) throw new Error('Prerendering: the page came out empty')

        const missing = missingAssets(page.html, bundle, config.build.assetsDir)
        if (missing.length) {
          throw new Error(`Prerendering: not part of the client build:\n  ${missing.join('\n  ')}`)
        }

        config.logger.info(
          `prerendered index.html as of ${today} (${Math.round(page.html.length / 1024)} kB)`,
        )
        return insertTeleports(
          html.replace(MOUNT_POINT, () => `<div id="app" data-now="${today}">${page.html}</div>`),
          page.teleports,
        )
      },
    },
  }
}
