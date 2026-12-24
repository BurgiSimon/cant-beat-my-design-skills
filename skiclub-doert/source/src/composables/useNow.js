import { onMounted, readonly, ref, watch } from 'vue'

// "Today" for countdowns and past/upcoming events. Ticks once a minute.
// For demos you can time-travel with ?heute=2027-03-07 in the URL.
//
// The page is prerendered at build time. So that hydration finds exactly the HTML it expects, the
// first render uses the build date (data-now on #app); the real date takes over once mounted.

const isServer = typeof window === 'undefined'

function noon(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '')) return null
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

const override = isServer ? null : noon(new URLSearchParams(window.location.search).get('heute'))
const buildDate = isServer
  ? noon(globalThis.__BUILD_DATE__)
  : noon(document.getElementById('app')?.dataset.now)

const initial = buildDate ?? override ?? new Date()
const now = ref(initial)
let running = false

function start() {
  if (running) return
  running = true
  now.value = override ?? new Date()
  if (!override) {
    setInterval(() => {
      now.value = new Date()
    }, 60_000)
  }
}

/**
 * Every caller gets its own ref that starts with the build date: sections hydrate one after the
 * other, so by the time a later one compares itself with the HTML the shared date has moved on.
 */
export function useNow() {
  const today = ref(initial)
  onMounted(() => {
    start()
    watch(now, (value) => (today.value = value), { immediate: true })
  })
  return readonly(today)
}
