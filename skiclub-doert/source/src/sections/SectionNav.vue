<script setup>
// Stands at the bottom of the first screen and stays at the top from there on.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { navLinks } from '@/data/club.js'

const current = ref('')
let observer = null
let edges = null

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

  // What the phone shows around the page: sky above the first screen, dusk below the last one
  const hero = document.querySelector('.hero')
  const tint = document.querySelector('meta[name="theme-color"]')
  const sky = tint.content
  edges = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (target === hero) tint.content = isIntersecting ? sky : '#ffffff'
      else document.documentElement.classList.toggle('is-dusk', isIntersecting)
    }
  })
  edges.observe(hero)
  edges.observe(sections.at(-1))
})

onBeforeUnmount(() => {
  observer?.disconnect()
  edges?.disconnect()
})
</script>

<template>
  <nav class="nav" aria-label="Seite">
    <ul role="list">
      <li v-for="link in navLinks" :key="link.id">
        <a :href="`#${link.id}`" :aria-current="current === link.id ? 'true' : undefined">
          {{ link.label }}
        </a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.nav {
  position: sticky;
  top: 0;
  z-index: 10;
  background: #fff;
}

.nav ul {
  display: flex;
  justify-content: space-between;
  max-width: var(--container);
  height: var(--nav-h);
  margin-inline: auto;
  padding-inline: calc(var(--gutter) - 6px);
  /* only with enlarged text */
  overflow-x: auto;
  scrollbar-width: none;
}

.nav ul::-webkit-scrollbar {
  display: none;
}

.nav a {
  position: relative;
  display: flex;
  align-items: center;
  height: 100%;
  padding-inline: 6px;
  color: var(--ink);
  font-size: 1rem;
  font-weight: 650;
  text-decoration: none;
}

.nav a::after {
  content: '';
  position: absolute;
  inset: auto 6px 9px;
  height: 3px;
  border-radius: 2px;
  background: transparent;
}

.nav a[aria-current]::after {
  background: var(--ink);
}

@media (max-width: 359px) {
  .nav a {
    padding-inline: 3px;
    font-size: 0.875rem;
  }
}

@media (min-width: 760px) {
  .nav ul {
    justify-content: flex-start;
    gap: 1.5rem;
  }
}
</style>
