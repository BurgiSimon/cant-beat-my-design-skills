<script setup>
// Stands at the bottom of the first screen and stays at the top from there on. The boot skis along
// its edge: at the left when the page begins, at the right when it is over.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import BootIcon from '@/components/brand/BootIcon.vue'
import { navLinks } from '@/data/club.js'

const root = ref(null)
const current = ref('')
let observer = null
let edges = null
let frame = 0

function track() {
  frame ||= requestAnimationFrame(() => {
    frame = 0
    const page = document.documentElement
    const way = page.scrollHeight - page.clientHeight
    const progress = Math.min(1, Math.max(0, page.scrollTop / way))
    root.value?.style.setProperty('--way', progress.toFixed(4))
  })
}

onMounted(() => {
  const sections = navLinks.map(({ id }) => document.getElementById(id))
  const inView = new Set()
  // a section is «current» while it covers the line a third down the screen
  observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) inView.add(target.id)
        else inView.delete(target.id)
      }
      current.value = [...inView].at(-1) ?? ''
    },
    { rootMargin: '-33% 0px -66% 0px' },
  )
  for (const section of sections) observer.observe(section)

  // What the phone shows around the page: sky above the first screen, black from there on
  const hero = document.querySelector('.hero')
  const tint = document.querySelector('meta[name="theme-color"]')
  const sky = tint.content
  edges = new IntersectionObserver(([{ isIntersecting }]) => {
    tint.content = isIntersecting ? sky : '#0a0b0d'
    document.documentElement.classList.toggle('is-bottom', !isIntersecting)
  })
  edges.observe(hero)

  window.addEventListener('scroll', track, { passive: true })
  window.addEventListener('resize', track, { passive: true })
  track()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  edges?.disconnect()
  window.removeEventListener('scroll', track)
  window.removeEventListener('resize', track)
  cancelAnimationFrame(frame)
})
</script>

<template>
  <nav ref="root" class="nav on-dark" aria-label="Seite">
    <ul role="list">
      <li v-for="link in navLinks" :key="link.id">
        <a
          class="display"
          :href="`#${link.id}`"
          :aria-current="current === link.id ? 'true' : undefined"
        >
          {{ link.label }}
        </a>
      </li>
    </ul>
    <span class="nav__run needs-script" aria-hidden="true">
      <span class="nav__skier"><BootIcon /></span>
    </span>
  </nav>
</template>

<style scoped>
.nav {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--ink);
  color: #fff;
}

.nav ul {
  display: flex;
  justify-content: space-between;
  max-width: var(--container);
  height: var(--nav-h);
  margin-inline: auto;
  padding: 0 calc(var(--gutter) - 6px) 9px;
  /* only with enlarged text */
  overflow-x: auto;
  scrollbar-width: none;
}

.nav ul::-webkit-scrollbar {
  display: none;
}

.nav a {
  display: flex;
  align-items: center;
  height: 100%;
  padding-inline: 6px;
  color: var(--muted-on-dark);
  font-size: 1.1875rem;
  letter-spacing: 0.01em;
  text-decoration: none;
  transition: color 0.2s;
}

.nav a[aria-current],
.nav a:hover {
  color: #fff;
}

/* the run: red behind the boot, still untouched before it */
.nav__run {
  --at: calc(var(--way, 0) * (100vw - 26px));

  position: absolute;
  inset: auto 0 0;
  height: 3px;
  overflow: visible;
  background: linear-gradient(var(--red) 0 0) 0 0 / calc(var(--at) + 10px) 100% no-repeat
    rgb(255 255 255 / 0.16);
  pointer-events: none;
}

.nav__skier {
  position: absolute;
  bottom: 2px;
  left: 2px;
  font-size: 17px;
  transform: translateX(var(--at)) rotate(5deg);
}

/* its ski */
.nav__skier::after {
  content: '';
  position: absolute;
  bottom: -2px;
  left: -5px;
  width: 27px;
  height: 2px;
  border-radius: 2px;
  background: #fff;
}

@media (max-width: 389px) {
  .nav ul {
    padding-inline: calc(var(--gutter) - 4px);
  }

  .nav a {
    padding-inline: 4px;
    font-size: 1.125rem;
  }
}

@media (max-width: 359px) {
  .nav ul {
    padding-inline: calc(var(--gutter) - 3px);
  }

  .nav a {
    padding-inline: 3px;
    font-size: 1rem;
  }
}

@media (min-width: 760px) {
  .nav ul {
    justify-content: flex-start;
    gap: 1.75rem;
    padding-bottom: 10px;
  }

  .nav a {
    font-size: 1.5rem;
  }

  .nav__run {
    --at: calc(var(--way, 0) * (100vw - 34px));
  }

  .nav__skier {
    font-size: 22px;
  }

  .nav__skier::after {
    width: 34px;
  }
}
</style>
