import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { imagetools } from 'vite-imagetools'

import { prerender } from './build/prerender.js'
import { siteFiles } from './build/site-files.js'

export default defineConfig(({ command, isSsrBuild }) => ({
  // Relative, so the build works on the club's own domain and in any folder
  base: './',

  plugins: [
    vue(),
    // Responsive AVIF/WebP variants at build time, without EXIF and GPS data
    imagetools(),
    siteFiles(),
    prerender(),
  ],

  experimental: {
    // Media in JS: './assets/…' relative to the page, exactly what the prerendered HTML contains
    renderBuiltUrl(filename, { hostType }) {
      if (hostType === 'js' && !/\.(js|css)$/.test(filename)) return `./${filename}`
    },
  },

  build: {
    modulePreload: { polyfill: false },
    cssCodeSplit: false,
  },

  define:
    command === 'build' && !isSsrBuild
      ? {
          __VUE_OPTIONS_API__: 'false',
          // HYDRATION_CHECK=1 bun run build → the console lists hydration mismatches in detail
          __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: String(Boolean(process.env.HYDRATION_CHECK)),
        }
      : {},

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
