// Entry of the prerender build (see build/prerender.js) – never shipped to the browser.
import { renderToString } from 'vue/server-renderer'
import { createSite } from './app.js'

/** `HeroSection` or, for a nested component, `HeroSection › StatusBoard`. */
function componentPath(instance) {
  const names = []
  for (let current = instance; current; current = current.$parent) {
    names.unshift(current.$options.__name ?? current.$options.name ?? 'Anonymous')
  }
  return names.filter((name) => name !== 'AsyncComponentWrapper').join(' › ')
}

/** Renders the whole page. Throws if a component fails – Vue alone would only log it. */
export async function render() {
  const app = createSite({ ssr: true })
  const failures = []
  app.config.errorHandler = (error, instance) => {
    failures.push({ component: componentPath(instance), error })
  }

  const context = {}
  const html = await renderToString(app, context)
  if (failures.length) {
    const list = failures.map(({ component, error }) => {
      const frames = error.stack.split('\n').filter((line) => /[\\/]src[\\/]/.test(line))
      return [`  ${component}: ${error.message}`, ...frames].join('\n')
    })
    throw new Error(`these components cannot be rendered without a browser:\n${list.join('\n')}`)
  }
  return { html, teleports: context.teleports ?? {} }
}
