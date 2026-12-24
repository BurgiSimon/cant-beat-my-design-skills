import { createApp, createSSRApp } from 'vue'
import App from './App.vue'

/** The site as a Vue app. `ssr` for prerendering and for hydrating prerendered HTML. */
export function createSite({ ssr = false } = {}) {
  return (ssr ? createSSRApp : createApp)(App)
}
