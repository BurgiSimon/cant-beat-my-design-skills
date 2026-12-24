<script setup>
// The round marker that stands along every Swiss piste. Here its number is the day of the event and
// its colour says how hard the event is going to be.
import { PISTES } from '@/data/events.js'

const props = defineProps({
  piste: { type: String, required: true },
  number: { type: String, default: '' },
})

const { label, level } = PISTES[props.piste]
</script>

<template>
  <span class="piste" :class="`piste--${props.piste}`">
    <span aria-hidden="true">{{ props.number }}</span>
    <span class="visually-hidden">Piste {{ label }}, {{ level }}.</span>
  </span>
</template>

<style scoped>
.piste {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--piste-size, 52px);
  height: var(--piste-size, 52px);
  border-radius: 50%;
  color: #fff;
  font-size: calc(var(--piste-size, 52px) * 0.46);
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.03em;
}

/* Overpass sits low in its line box */
.piste > :first-child {
  transform: translateY(0.06em);
}

.piste--blue {
  background: var(--piste-blue);
}

.piste--red {
  background: var(--piste-red);
}

.piste--black {
  background: var(--piste-black);
}

.piste--yellow {
  background: var(--piste-yellow);
  color: var(--ink);
}
</style>
