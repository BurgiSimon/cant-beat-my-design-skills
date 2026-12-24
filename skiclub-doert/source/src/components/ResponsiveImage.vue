<script setup>
import { computed, onMounted, ref, watch } from 'vue'

const props = defineProps({
  /** `{ picture, placeholder }` as returned by `photo()` in data/photos.js */
  image: { type: Object, required: true },
  alt: { type: String, required: true },
  sizes: { type: String, default: '100vw' },
  loading: { type: String, default: 'lazy' },
  fetchpriority: { type: String, default: 'auto' },
  /** 'cover' fills its parent, 'natural' keeps the photo's aspect ratio, 'contain' letterboxes */
  fit: { type: String, default: 'cover' },
  position: { type: String, default: '50% 50%' },
})

const imgRef = ref(null)
// Fades a lazy photo in over its stand-in. Only ever true in the browser, so the prerendered HTML
// shows its photos without JavaScript, too; eager photos are never held back.
const pending = ref(false)
const loaded = ref(false)

const standIn = computed(() => `url("${props.image.placeholder}")`)

function check() {
  const img = imgRef.value
  loaded.value = Boolean(img?.complete && img.naturalWidth > 0)
  pending.value = props.loading === 'lazy' && !loaded.value
}

function onLoad() {
  loaded.value = true
  pending.value = false
}

onMounted(check)
watch(() => props.image, check, { flush: 'post' })
</script>

<template>
  <picture
    class="rimg"
    :class="[`rimg--${props.fit}`, { 'is-loading': pending, 'is-loaded': loaded }]"
    :style="{ '--placeholder': standIn }"
  >
    <source
      v-for="(srcset, format) in props.image.picture.sources"
      :key="format"
      :type="`image/${format}`"
      :srcset="srcset"
      :sizes="props.sizes"
    />
    <img
      ref="imgRef"
      :src="props.image.picture.img.src"
      :width="props.image.picture.img.w"
      :height="props.image.picture.img.h"
      :alt="props.alt"
      :loading="props.loading"
      :fetchpriority="props.fetchpriority"
      decoding="async"
      :style="{ objectPosition: props.position }"
      @load="onLoad"
      @error="pending = false"
    />
  </picture>
</template>

<style scoped>
.rimg {
  position: relative;
  display: block;
  overflow: hidden;
  background: var(--rimg-bg, #c9ced3);
}

/* the blurred stand-in; stays behind the photo, so it also covers a slow connection without JS */
.rimg::before {
  content: '';
  position: absolute;
  inset: -8%;
  background-image: var(--placeholder);
  background-size: cover;
  background-position: center;
  filter: blur(14px);
}

/* Nobody sees it any more once the photo has faded in, but the blur would be painted again and again
   while scrolling. The coarse picture itself stays for browsers that decode the photo anew. */
.rimg.is-loaded::before {
  filter: none;
  transition: filter 0s 0.6s;
}

.rimg img {
  position: relative;
  width: 100%;
  transition: opacity 0.35s ease;
}

.rimg.is-loading img {
  opacity: 0;
  transition: none;
}

.rimg--cover,
.rimg--contain {
  width: 100%;
  height: 100%;
}

.rimg--cover img {
  height: 100%;
  object-fit: cover;
}

.rimg--contain {
  background: transparent;
}

.rimg--contain::before {
  inset: 0;
  background-repeat: no-repeat;
  background-size: contain;
}

.rimg--contain.is-loaded::before {
  display: none;
}

.rimg--contain img {
  height: 100%;
  object-fit: contain;
}
</style>
