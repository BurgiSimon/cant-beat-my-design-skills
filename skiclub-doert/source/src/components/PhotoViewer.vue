<script setup>
// Full screen, one photo at a time: swipe sideways to go on, pull down to close – like the phone's
// own photo app. The swiping is the browser's scrolling, so it feels the way it does everywhere else.
import { nextTick, onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import ResponsiveImage from './ResponsiveImage.vue'

const props = defineProps({
  photos: { type: Array, required: true },
})

const dialog = ref(null)
const strip = ref(null)
const current = ref(0)
const shown = ref(false)
const pull = ref(0)

const zoomed = ref(false)

function show(index) {
  current.value = index
  strip.value.children[index]?.scrollIntoView({
    behavior: 'instant',
    block: 'nearest',
    inline: 'start',
  })
}

/** For the keyboard and the mouse; goes round at the ends. */
function step(by) {
  const { length } = props.photos
  show((current.value + by + length) % length)
}

async function open(index) {
  shown.value = true
  await nextTick()
  dialog.value.showModal()
  show(index)
  strip.value.focus({ preventScroll: true })
  // The phone's way back leads out of the photos and not off the page, which stays where it is
  history.scrollRestoration = 'manual'
  history.pushState({ viewer: true }, '')
  window.addEventListener('popstate', onBack)
  window.visualViewport?.addEventListener('resize', onZoom)
}

function onBack() {
  window.removeEventListener('popstate', onBack)
  if (dialog.value?.open) dialog.value.close()
  setTimeout(() => (history.scrollRestoration = 'auto'))
}

function onZoom() {
  zoomed.value = window.visualViewport.scale > 1.05
}

function onScroll() {
  current.value = Math.round(strip.value.scrollLeft / strip.value.clientWidth)
}

function onKey(event) {
  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
  if (!by) return
  event.preventDefault()
  step(by)
}

/* --- pull down to close --- */

let start = null

function onDown(event) {
  // zoomed in, a finger moves the photo
  start = event.pointerType === 'mouse' || !event.isPrimary || zoomed.value ? null : event
}

function onMove(event) {
  if (!start) return
  const x = Math.abs(event.clientX - start.clientX)
  const y = event.clientY - start.clientY
  pull.value = y > x ? Math.max(0, y) : 0
}

function onUp() {
  start = null
  if (pull.value > 90) dialog.value.close()
  else pull.value = 0
}

function onClose() {
  shown.value = false
  pull.value = 0
  zoomed.value = false
  window.visualViewport?.removeEventListener('resize', onZoom)
  if (history.state?.viewer) history.back()
}

onBeforeUnmount(() => {
  window.removeEventListener('popstate', onBack)
  window.visualViewport?.removeEventListener('resize', onZoom)
})

defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="viewer on-dark" aria-label="Fotos" @close="onClose" @keydown="onKey">
    <template v-if="shown">
      <ul
        ref="strip"
        class="viewer__strip"
        :class="{ 'is-zoomed': zoomed }"
        role="list"
        tabindex="-1"
        :style="{ transform: pull ? `translateY(${pull}px)` : undefined }"
        @scroll.passive="onScroll"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <li v-for="(item, index) in props.photos" :key="item.file">
          <ResponsiveImage
            :image="item"
            :alt="item.alt"
            sizes="100vw"
            fit="contain"
            :loading="Math.abs(index - current) < 2 ? 'eager' : 'lazy'"
            :fetchpriority="index === current ? 'high' : 'auto'"
          />
          <p>{{ item.caption }}</p>
        </li>
      </ul>
      <p class="viewer__count" aria-live="polite">
        {{ current + 1 }} von {{ props.photos.length }}
      </p>
      <button type="button" class="viewer__step" @click="step(-1)">
        <AppIcon name="chevron-left" />
        <span class="visually-hidden">Vorheriges Foto</span>
      </button>
      <button type="button" class="viewer__step is-next" @click="step(1)">
        <AppIcon name="chevron-right" />
        <span class="visually-hidden">Nächstes Foto</span>
      </button>
      <button type="button" class="viewer__close" @click="dialog.close()">
        <AppIcon name="close" />
        <span class="visually-hidden">Schliessen</span>
      </button>
    </template>
  </dialog>
</template>

<style scoped>
.viewer {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  overflow: hidden;
  background: #0b0d10;
  color: #fff;
}

.viewer__strip {
  display: flex;
  height: 100%;
  overflow: auto hidden;
  overscroll-behavior: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  touch-action: pan-x pinch-zoom;
  outline: none;
}

.viewer__strip.is-zoomed {
  overscroll-behavior: auto;
  touch-action: auto;
}

.viewer__strip::-webkit-scrollbar {
  display: none;
}

.viewer__strip li {
  display: grid;
  flex: 0 0 100%;
  grid-template-rows: minmax(0, 1fr) auto;
  padding: calc(env(safe-area-inset-top) + 60px) 0 calc(env(safe-area-inset-bottom) + 16px);
  scroll-snap-align: start;
  scroll-snap-stop: always;
}

.viewer__strip p {
  min-height: 5.2em;
  padding: 14px var(--gutter) 0;
  font-size: 1.125rem;
  line-height: 1.35;
}

.viewer__count {
  position: absolute;
  top: calc(env(safe-area-inset-top) + 20px);
  left: var(--gutter);
  line-height: 1.3;
}

.viewer__close {
  position: absolute;
  top: calc(env(safe-area-inset-top) + 8px);
  right: 8px;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 22px;
  cursor: pointer;
}

/* a finger swipes, a mouse needs something to click */
.viewer__step {
  position: absolute;
  top: calc(50% - 48px);
  left: 8px;
  display: none;
  place-items: center;
  width: 64px;
  height: 96px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 28px;
  cursor: pointer;
}

.viewer__step.is-next {
  right: 8px;
  left: auto;
}

@media (hover: hover) and (pointer: fine) {
  .viewer__step {
    display: grid;
  }
}

/* The phone sideways: all of the height for the photo */
@media (orientation: landscape) and (max-height: 500px) {
  .viewer__strip li {
    position: relative;
    padding-block: 0;
  }

  .viewer__strip p {
    position: absolute;
    inset: auto 0 0;
    min-height: 0;
    padding-block: 28px calc(env(safe-area-inset-bottom) + 14px);
    background: linear-gradient(transparent, rgb(11 13 16 / 0.8));
  }
}
</style>
