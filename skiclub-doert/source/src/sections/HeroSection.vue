<script setup>
// The whole first screen is one photo. Its sky goes on upwards behind the headline, and what the two
// of them are pointing at is the next event.
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import BootIcon from '@/components/brand/BootIcon.vue'
import BrandWordmark from '@/components/brand/BrandWordmark.vue'
import { useNow } from '@/composables/useNow.js'
import { letItSnow } from '@/composables/useSnow.js'
import { instagramUrl, pointingCaptions } from '@/data/club.js'
import { PISTES, events } from '@/data/events.js'
import { photo } from '@/data/photos.js'
import { countdownLabel, dateParts, daysUntil, splitByDate } from '@/utils/date.js'

const now = useNow()

/** The next event and, if that one is for members only, the next one for everybody. */
const next = computed(() => {
  const { upcoming } = splitByDate(events, now.value)
  const open = upcoming.find((event) => event.public)
  return [...new Set([upcoming[0], open])].filter(Boolean).map((event) => ({
    ...event,
    ...dateParts(event.date),
    who: event.public ? 'für alle' : 'Mitglieder',
    left: countdownLabel(daysUntil(event.date, now.value)),
  }))
})

const doert = photo('skitag-doert')
const line = ref(0)
const shout = () => (line.value = (line.value + 1) % pointingCaptions.length)
</script>

<template>
  <header class="hero on-dark">
    <div class="hero__top">
      <span class="hero__brand">
        <BootIcon class="hero__boot" />
        <BrandWordmark class="hero__wordmark" />
      </span>
      <span class="hero__icons">
        <button type="button" class="needs-script" @click="letItSnow">
          <AppIcon name="snowflake" />
          <span class="visually-hidden">Schneien lassen</span>
        </button>
        <a v-if="instagramUrl" :href="instagramUrl" target="_blank" rel="noopener">
          <AppIcon name="instagram" />
          <span class="visually-hidden"
            >Skiclub Kestenholz auf Instagram (öffnet in neuem Tab)</span
          >
        </a>
      </span>
    </div>

    <div class="hero__text">
      <h1 class="hero__title">
        Mir fahre <br />Ski.
        <span class="hero__mostly hand">meischtens.</span>
      </h1>
      <ul class="hero__next" role="list" aria-label="Nächste Anlässe">
        <li v-for="event in next" :key="event.id">
          <a class="pass" :class="`is-${event.piste}`" :href="`#anlass-${event.id}`">
            <span class="pass__stub">
              <span class="pass__day display">{{ event.day }}</span>
              <span class="pass__month">{{ event.weekday }}<br />{{ event.month }}</span>
              <span class="visually-hidden">, Piste {{ PISTES[event.piste].label }}:</span>
            </span>
            <span class="pass__body">
              <span class="pass__title display">{{ event.title }}</span>
              <span class="pass__info">{{ event.who }}, {{ event.left }}</span>
            </span>
          </a>
        </li>
      </ul>
    </div>

    <div class="hero__photo">
      <ResponsiveImage
        :image="doert"
        alt="Sechs Skifahrer am Pistenrand schauen in dieselbe Richtung, zwei davon zeigen dramatisch dorthin"
        sizes="(min-width: 760px) 62vw, 100vw"
        position="50% 60%"
        loading="eager"
        fetchpriority="high"
      />
      <button type="button" class="hero__shout hand" @click="shout">
        <span aria-live="polite">«{{ pointingCaptions[line] }}»</span>
        <span class="visually-hidden"> Nächster Spruch</span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.hero {
  --photo-h: calc(100vw * 4 / 3);

  display: flex;
  flex-direction: column;
  justify-content: space-between;
  /* what Safari leaves free, minus the navigation below */
  min-height: calc(100svh - var(--nav-h));
  overflow: hidden;
  background: linear-gradient(var(--sky-top), var(--sky) 38%);
  color: #fff;
}

/* On a short phone the slope gives way, not the navigation */
@media (max-width: 759px) and (orientation: portrait) {
  .hero {
    max-height: max(440px, calc(100svh - var(--nav-h)));
  }
}

.hero__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(env(safe-area-inset-top) + 6px) calc(var(--gutter) - 12px) 0 var(--gutter);
}

.hero__brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hero__boot {
  font-size: 32px;
}

.hero__wordmark {
  font-size: 15px;
}

.hero__icons {
  display: flex;
}

.hero__icons > * {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  font-size: 20px;
}

.hero__text {
  position: relative;
  z-index: 1;
  padding: 6px var(--gutter) 0;
}

.hero__title {
  font-size: min(22.8vw, 12.9svh);
  white-space: nowrap;
  line-height: 0.84;
}

/* written on a strip of red tape, for the sky is no ground for red letters */
.hero__mostly {
  display: inline-block;
  margin-left: 0.05em;
  padding: 0.02em 0.4em 0.14em;
  background: var(--red);
  font-size: 0.46em;
  letter-spacing: 0;
  line-height: 1;
  text-transform: none;
  rotate: -4deg;
  translate: 0 -0.28em;
}

.hero__next {
  display: grid;
  margin-top: 12px;
}

/* Of two, the one for members only shows where both fit above the slope; the one everybody is invited to
   always does. In svh and not as a media query, or it would come and go with Safari's address bar. */
.hero__next li:not(:last-child) {
  max-height: clamp(0px, (100svh - 318px - 112vw) * 999, 68px);
  overflow: hidden;
}

.hero__next li:not(:last-child):has(:focus-visible) {
  max-height: none;
}

.hero__next li:not(:last-child) .pass {
  margin-bottom: 8px;
}

/* --- a ticket: the stub has the colour of the piste, two punched notches where it tears off --- */

.pass {
  --stub: 82px;
  --hole: radial-gradient(circle 6px at var(--stub) 0, #0000 97%, #000);
  --hole-2: radial-gradient(circle 6px at var(--stub) 100%, #0000 97%, #000);

  display: grid;
  grid-template-columns: var(--stub) 1fr;
  width: min(100%, 330px);
  min-height: 60px;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
  color: var(--ink);
  text-decoration: none;
  -webkit-mask:
    var(--hole) top / 100% 51% no-repeat,
    var(--hole-2) bottom / 100% 51% no-repeat;
  mask:
    var(--hole) top / 100% 51% no-repeat,
    var(--hole-2) bottom / 100% 51% no-repeat;
}

/* inside, for the mask cuts off what is outside */
.pass:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: -6px;
}

.pass__stub {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  background: var(--piste-blue);
  color: #fff;
}

.is-red .pass__stub {
  background: var(--piste-red);
}

.is-black .pass__stub {
  background: var(--piste-black);
}

.is-yellow .pass__stub {
  background: var(--piste-yellow);
  color: var(--ink);
}

.pass__day {
  font-size: 2.5rem;
}

.pass__month {
  font-size: 0.8125rem;
  font-weight: 700;
  line-height: 1.15;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

.pass__body {
  display: grid;
  gap: 5px;
  align-content: center;
  padding-block: 8px;
  padding-left: 14px;
  border-left: 2px dashed var(--line);
}

.pass__title {
  font-size: min(5.9vw, 1.5rem);
}

.pass__info {
  color: var(--muted);
  font-size: 0.9375rem;
  line-height: 1;
}

/* The text ends where the slope begins, a good quarter down the photo */
.hero__photo {
  position: relative;
  flex: none;
  height: var(--photo-h);
  margin-block: calc(var(--photo-h) * -0.27) calc(var(--photo-h) * -0.1);
}

.hero__photo .rimg {
  background: none;
  -webkit-mask-image: linear-gradient(transparent 14%, #000 42%);
  mask-image: linear-gradient(transparent 14%, #000 42%);
}

.hero__shout {
  position: absolute;
  bottom: 62.2%;
  left: 14%;
  padding: 3px 15px 7px;
  border: 0;
  border-radius: 14px;
  background: #fff;
  color: var(--ink);
  font-size: min(7vw, 1.625rem);
  white-space: nowrap;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

/* a finger needs more than the bubble */
.hero__shout::before {
  content: '';
  position: absolute;
  inset: -4px -12px -40px;
}

.hero__shout::after {
  content: '';
  position: absolute;
  top: calc(100% - 1px);
  left: 28px;
  width: 16px;
  height: 11px;
  background: #fff;
  clip-path: polygon(0 0, 100% 0, 12% 100%);
}

@media (prefers-reduced-motion: no-preference) {
  .hero__shout {
    transform-origin: 34px calc(100% + 11px);
    animation: shout 0.45s 0.7s cubic-bezier(0.2, 1.3, 0.4, 1) backwards;
  }

  .hero__shout:active {
    transform: scale(0.96);
  }

  .hero__mostly {
    animation: stick 0.35s 0.35s cubic-bezier(0.2, 1.3, 0.4, 1) backwards;
  }

  @keyframes shout {
    from {
      opacity: 0;
      transform: scale(0.4);
    }
  }

  @keyframes stick {
    from {
      opacity: 0;
      rotate: 6deg;
      scale: 1.5;
    }
  }
}

/* From the tablet on, and on a phone held sideways, the photo stands on the right behind a slanted edge,
   and they point at the text */
@media (min-width: 760px), (orientation: landscape) and (max-height: 500px) {
  .hero {
    display: grid;
    grid-template: auto 1fr / 46fr 54fr;
    min-height: 0;
    height: min(calc(100svh - var(--nav-h)), 60vw, 940px);
    background: var(--ink);
  }

  .hero__top {
    position: relative;
    z-index: 1;
    grid-area: 1 / 1 / 2 / -1;
    padding: 24px calc(var(--edge) - 12px) 0 var(--edge);
  }

  .hero__boot {
    font-size: 48px;
  }

  .hero__wordmark {
    font-size: 21px;
  }

  .hero__icons {
    gap: 4px;
    padding-inline: 4px;
    border-radius: 999px;
    background: rgb(10 11 13 / 0.5);
  }

  .hero__text {
    grid-area: 2 / 1 / 3 / 2;
    align-self: center;
    padding: 0 2vw 24px var(--edge);
  }

  .hero__title {
    font-size: min(10.4vw, 10rem);
  }

  .hero__next {
    margin-top: clamp(18px, 3vw, 48px);
  }

  .hero__next li:not(:last-child) {
    max-height: none;
  }

  .pass {
    --stub: clamp(96px, 9vw, 104px);

    width: min(100%, 400px);
    min-height: 76px;
  }

  /* black on black */
  .is-black .pass__stub {
    border-radius: 8px 0 0 8px;
    box-shadow: inset 0 0 0 2px #fff;
  }

  .pass__day {
    font-size: clamp(2.5rem, 3.6vw, 3.25rem);
  }

  .pass__month {
    font-size: clamp(0.8125rem, 1.1vw, 0.9375rem);
  }

  .pass__title {
    font-size: clamp(1.375rem, 2.6vw, 1.875rem);
  }

  .pass__info {
    font-size: 1rem;
  }

  .hero__photo {
    grid-area: 1 / 2 / 3 / 3;
    height: auto;
    min-height: 0;
    margin: 0 0 0 -3vw;
    clip-path: polygon(5vw 0, 100% 0, 100% 100%, 0 100%);
  }

  .hero__photo .rimg {
    position: absolute;
    inset: 0;
    /* the ski pole in the snow at the very bottom stays outside */
    height: 108%;
    -webkit-mask-image: none;
    mask-image: none;
  }

  .hero__photo :deep(img) {
    object-position: 50% 54% !important;
  }

  /* where the mouth is, with the photo covering its box from 54% down */
  .hero__shout {
    bottom: calc(41.7% + 13vw);
    left: 15%;
    font-size: clamp(1.625rem, 2.4vw, 2.5rem);
  }
}

/* The phone sideways: there is room for the headline and one event */
@media (orientation: landscape) and (max-height: 500px) {
  .hero {
    min-height: calc(100svh - var(--nav-h));
    height: auto;
  }

  .hero__top {
    padding-top: 6px;
  }

  .hero__boot {
    font-size: 32px;
  }

  .hero__wordmark {
    font-size: 15px;
  }

  .hero__text {
    padding-bottom: 14px;
  }

  .hero__title {
    font-size: 8.6vw;
  }

  .hero__next {
    margin-top: 10px;
  }

  .hero__next li:not(:last-child) {
    display: none;
  }

  .pass {
    --stub: 82px;

    min-height: 60px;
  }

  .pass__day {
    font-size: 2.5rem;
  }

  .pass__title {
    font-size: 1.375rem;
  }

  .hero__photo .rimg {
    height: 100%;
  }

  /* leaves room above their heads for the bubble */
  .hero__photo :deep(img) {
    object-position: 50% 45% !important;
  }

  .hero__shout {
    bottom: calc(55% + 6.2vw);
    font-size: 1.375rem;
  }
}
</style>
