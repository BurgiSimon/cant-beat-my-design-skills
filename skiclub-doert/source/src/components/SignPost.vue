<script setup>
// What the club does, on the kind of signpost that stands at every fork: where to, and how long it takes.
import { disciplines } from '@/data/club.js'
</script>

<template>
  <ul class="post" role="list">
    <li v-for="item in disciplines" :key="item.title" class="sign" :class="`is-${item.piste}`">
      <span class="sign__board">
        <strong class="display">{{ item.title }}</strong>
        <span class="sign__time">{{ item.time }}</span>
        <span class="sign__text">{{ item.text }}</span>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.post {
  position: relative;
  display: grid;
  gap: 12px;
  padding-block: 18px 34px;
}

/* the post itself, with the light from the left */
.post::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 calc(50% - 6px);
  width: 12px;
  border-radius: 6px 6px 0 0;
  background: linear-gradient(90deg, #6d757e, #c9d0d6 35%, #8b939c 60%, #4b5259);
}

.sign {
  --tip: 24px;
  --color: var(--piste-blue);
  --on: #fff;
  --arrow: polygon(0 0, calc(100% - var(--tip)) 0, 100% 50%, calc(100% - var(--tip)) 100%, 0 100%);

  position: relative;
  width: 94%;
}

.sign:nth-child(even) {
  --arrow: polygon(var(--tip) 0, 100% 0, 100% 100%, var(--tip) 100%, 0 50%);

  justify-self: end;
}

.sign.is-red {
  --color: var(--piste-red);
}

/* black on black: the board has a white rim, as they have on the slope */
.sign.is-black {
  --color: var(--ink);

  padding: 2.5px;
  background: #fff;
  clip-path: var(--arrow);
}

.sign.is-yellow {
  --color: var(--piste-yellow);
  --on: var(--ink);
}

.sign__board {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 3px 12px;
  align-items: end;
  padding: 11px calc(var(--tip) + 10px) 11px 14px;
  background: var(--color);
  color: var(--on);
  clip-path: var(--arrow);
}

.sign:nth-child(even) .sign__board {
  padding-inline: calc(var(--tip) + 6px) 16px;
}

.sign strong {
  font-size: min(10.4vw, 3.25rem);
}

.sign__time {
  font-size: 1.0625rem;
  font-weight: 650;
  line-height: 1;
}

.sign__text {
  grid-column: 1 / -1;
  font-size: 0.9375rem;
  line-height: 1.25;
}

@media (min-width: 760px) {
  .post {
    gap: 16px;
    padding-block: 26px 0;
  }

  .sign__board {
    padding-block: 15px;
  }

  .sign strong {
    font-size: clamp(2.5rem, 4vw, 3.5rem);
  }
}
</style>
