<script setup>
// Muted clip that plays while it is on screen. The still is a lazy <img> underneath, so it also
// shows without JavaScript, on paper and while the clip is loading; the clip itself is only
// fetched once it comes near the viewport.
// Reduced motion and data saver: still + play button, nothing moves until somebody asks for it.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { useReducedMotion } from '@/composables/useReducedMotion.js'

const props = defineProps({
  src: { type: String, required: true },
  /** Optional VP9 fallback for browsers without H.264 */
  webm: { type: String, default: '' },
  poster: { type: String, required: true },
  /** Describes what is to be seen (alt text) */
  label: { type: String, required: true },
  /** Short name for the play/pause button, e.g. 'Schanze' */
  name: { type: String, required: true },
})

const rootRef = ref(null)
const videoRef = ref(null)
const playing = ref(false)
/** First frame is there: the clip may cover the still */
const started = ref(false)
const near = ref(false)
const printing = ref(false)
const reducedMotion = useReducedMotion()

let visible = false
/** What the visitor asked for: true (play), false (pause) or null (nothing yet) */
let wish = null
let observer = null
let nearObserver = null

function mayAutoplay() {
  return !reducedMotion.value && !navigator.connection?.saveData
}

async function start() {
  const video = videoRef.value
  if (!video) return
  if (video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) video.load()
  try {
    await video.play()
  } catch (error) {
    // AbortError: paused again before the first frame. NotAllowedError: iOS low power mode.
    // Both simply leave the still and the play button.
    playing.value = !video.paused
    if (error.name === 'NotSupportedError') onError()
  }
}

function sync() {
  if (visible && (wish ?? mayAutoplay())) start()
  else videoRef.value?.pause()
}

function toggle() {
  wish = videoRef.value.paused
  if (wish) start()
  else videoRef.value.pause()
}

function onError() {
  wish = null
  // play() is still pending here; without this the element would count as playing
  videoRef.value?.pause()
}

function onBeforePrint() {
  printing.value = true
}

watch(reducedMotion, sync)

onMounted(() => {
  // Vue sets `muted` as a property only for elements it creates, not for hydrated ones
  videoRef.value.muted = true
  window.addEventListener('beforeprint', onBeforePrint)

  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(-1)
      // A tall clip on a low screen never shows a third of itself, half a screenful is fine too
      const covers =
        entry.intersectionRect.height >= (entry.rootBounds?.height ?? Infinity) / 2 &&
        entry.intersectionRect.width >= entry.boundingClientRect.width / 2
      const next = entry.isIntersecting && (entry.intersectionRatio >= 0.33 || covers)
      if (next === visible) return
      visible = next
      sync()
    },
    { threshold: [0, 0.15, 0.33, 0.5, 0.75] },
  )
  observer.observe(rootRef.value)

  nearObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.at(-1).isIntersecting) return
      near.value = true
      nearObserver.disconnect()
    },
    { rootMargin: '60% 0px' },
  )
  nearObserver.observe(rootRef.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeprint', onBeforePrint)
  observer?.disconnect()
  nearObserver?.disconnect()
})
</script>

<template>
  <div ref="rootRef" class="auto-video" :class="{ 'is-playing': playing, 'has-frame': started }">
    <img
      class="auto-video__still"
      :src="props.poster"
      :alt="props.label"
      :loading="printing ? 'eager' : 'lazy'"
      decoding="async"
    />
    <!-- The still carries the description; the clip is silent and has no native controls -->
    <video
      ref="videoRef"
      loop
      :preload="near ? 'metadata' : 'none'"
      muted
      playsinline
      disablepictureinpicture
      tabindex="-1"
      aria-hidden="true"
      @play="playing = true"
      @pause="playing = false"
      @playing="started = true"
    >
      <source :src="props.src" type="video/mp4" @error="props.webm || onError()" />
      <source v-if="props.webm" :src="props.webm" type="video/webm" @error="onError" />
    </video>
    <button type="button" class="auto-video__toggle" @click="toggle">
      <AppIcon :name="playing ? 'pause' : 'play'" />
      <span class="visually-hidden">
        Video «{{ props.name }}» {{ playing ? 'pausieren' : 'abspielen' }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.auto-video {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--quiet);
}

.auto-video__still,
.auto-video video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.auto-video video {
  opacity: 0;
}

.auto-video.has-frame video {
  opacity: 1;
}

/* small to look at, big enough for a thumb */
.auto-video__toggle {
  position: absolute;
  right: 0;
  bottom: 0;
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 0;
  background: none;
  color: #fff;
}

.auto-video__toggle::before {
  content: '';
  position: absolute;
  inset: 10px;
  border-radius: 50%;
  background: rgb(12 16 20 / 0.55);
}

.auto-video__toggle .app-icon {
  position: relative;
  width: 18px;
  height: 18px;
}

.auto-video__toggle:focus-visible {
  outline: 3px solid #fff;
  outline-offset: -8px;
}
</style>
