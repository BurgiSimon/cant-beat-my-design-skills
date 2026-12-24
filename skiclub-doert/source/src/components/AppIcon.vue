<script setup>
// Line icons in the stroke style of the boot logo (24×24 grid).
import { computed } from 'vue'

const props = defineProps({
  name: { type: String, required: true },
  title: { type: String, default: '' },
})

const ICONS = {
  close: 'M6 6l12 12M18 6 6 18',
  instagram:
    'M7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17.3 6.7h.01',
  snowflake:
    'M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.4 4.4 12 7l2.6-2.6M9.4 19.6 12 17l2.6 2.6M4 11l3.6-1-1-3.6M20 13l-3.6 1 1 3.6M6.6 17.6l1-3.6L4 13M17.4 6.4l-1 3.6 3.6 1',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  'chevron-down': 'M5 9l7 7 7-7',
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
}

// drawn filled
const FILLED = {
  play: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2z',
}

const path = computed(() => ICONS[props.name])
const filled = computed(() => FILLED[props.name])
</script>

<template>
  <svg
    class="app-icon"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    :role="title ? 'img' : undefined"
    :aria-label="title || undefined"
    :aria-hidden="title ? undefined : 'true'"
    focusable="false"
  >
    <path v-if="filled" :d="filled" fill="currentColor" stroke="none" />
    <path v-else :d="path" />
  </svg>
</template>

<style scoped>
.app-icon {
  display: inline-block;
  width: 1.25em;
  height: 1.25em;
  flex: none;
  vertical-align: -0.2em;
}
</style>
