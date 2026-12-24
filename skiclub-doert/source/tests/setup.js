// src/data/photos.js uses Vite's import.meta.glob, which Bun does not know. For the tests the call is
// replaced by the files that really exist, in the shape vite-imagetools would return them.
import { plugin } from 'bun'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const picture = (file) => ({
  sources: { webp: `${file} 800w, ${file} 1200w` },
  img: { src: file, w: 800, h: 600 },
})

plugin({
  name: 'import-meta-glob',
  setup(build) {
    build.onLoad({ filter: /src[\\/]data[\\/]photos\.js$/ }, ({ path }) => {
      const contents = readFileSync(path, 'utf8').replace(
        /import\.meta\.glob\('([^']+)', (\{[^}]*\})\)/g,
        (_call, pattern, options) => {
          const folder = dirname(pattern)
          const extension = basename(pattern).replace('*', '')
          const asPicture = options.includes('as=picture')
          const entries = readdirSync(join(dirname(path), folder))
            .filter((file) => file.endsWith(extension))
            .map((file) => [`${folder}/${file}`, asPicture ? picture(file) : file])
          return JSON.stringify(Object.fromEntries(entries))
        },
      )
      return { contents, loader: 'js' }
    })
  },
})
