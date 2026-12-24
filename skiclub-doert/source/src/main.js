import { createSite } from './app.js'

import './styles/main.css'

// `bun run build` prerenders the page into index.html; in dev #app is empty.
const element = document.getElementById('app')
createSite({ ssr: element.childElementCount > 0 }).mount(element)

// Smooth anchor scrolling only after load, so deep links (/#agenda) land at once
const ready = () => requestAnimationFrame(() => document.documentElement.classList.add('is-ready'))
if (document.readyState === 'complete') ready()
else window.addEventListener('load', ready, { once: true })
