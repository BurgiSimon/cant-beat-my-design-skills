<script setup>
// The whole first screen is one photo. Its sky goes on upwards behind the headline, its snow goes on
// downwards as the page, and what the two of them are pointing at is the next event.
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import PisteSign from '@/components/PisteSign.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import BootIcon from '@/components/brand/BootIcon.vue'
import BrandWordmark from '@/components/brand/BrandWordmark.vue'
import { useNow } from '@/composables/useNow.js'
import { club, instagramUrl, pointingCaptions } from '@/data/club.js'
import { events } from '@/data/events.js'
import { photo } from '@/data/photos.js'
import { countdownLabel, dateParts, daysUntil, splitByDate } from '@/utils/date.js'

const now = useNow()

/** The next event and, if that one is for members only, the next one for everybody. */
const next = computed(() => {
  const { upcoming } = splitByDate(events, now.value)
  const open = upcoming.find((event) => event.public)
  return [...new Set([upcoming[0], open])].filter(Boolean).map((event, index) => {
    const { day, short } = dateParts(event.date)
    const note = index ? 'für alle' : countdownLabel(daysUntil(event.date, now.value))
    const title = event.public ? event.title : `${event.title} (intern)`
    return {
      ...event,
      title,
      day: String(day),
      when: `${short}, ${note.replaceAll(' ', '\u00a0')}`,
    }
  })
})

const doert = photo('skitag-doert')
const line = ref(0)
const shout = () => (line.value = (line.value + 1) % pointingCaptions.length)
</script>

<template>
  <header class="hero">
    <div class="hero__top">
      <span class="hero__brand">
        <BootIcon class="hero__boot" />
        <BrandWordmark class="hero__wordmark" />
      </span>
      <a
        v-if="instagramUrl"
        class="hero__insta"
        :href="instagramUrl"
        target="_blank"
        rel="noopener"
      >
        <AppIcon name="instagram" />
        <span class="visually-hidden">Skiclub Kestenholz auf Instagram (öffnet in neuem Tab)</span>
      </a>
    </div>

    <div class="hero__text">
      <h1 class="hero__title">Mir fahre Ski. <br />Meischtens.</h1>
      <p class="hero__lead">
        {{ club.members }} Kollegen aus {{ club.dialectName }}, mit mehr Plausch als Ehrgeiz.
      </p>
      <ul class="hero__next" role="list" aria-label="Nächste Anlässe">
        <li v-for="event in next" :key="event.id">
          <a class="hero__event" :href="`#anlass-${event.id}`">
            <PisteSign :piste="event.piste" :number="event.day" />
            <span>
              <strong>{{ event.title }}</strong>
              <span>{{ event.when }}</span>
            </span>
          </a>
        </li>
      </ul>
    </div>

    <div class="hero__photo">
      <ResponsiveImage
        :image="doert"
        alt="Sechs Skifahrer am Pistenrand schauen in dieselbe Richtung, zwei davon zeigen dramatisch dorthin"
        sizes="(min-width: 760px) 56vw, 100vw"
        position="50% 60%"
        loading="eager"
        fetchpriority="high"
      />
      <button type="button" class="hero__shout" @click="shout">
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

.hero__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(env(safe-area-inset-top) + 8px) calc(var(--gutter) - 12px) 0 var(--gutter);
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

.hero__insta {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  font-size: 20px;
}

.hero__text {
  position: relative;
  z-index: 1;
  padding: 10px var(--gutter) 0;
}

.hero__title {
  font-size: max(2.4rem, min(14vw, 7.4svh));
  line-height: 0.98;
}

.hero__lead {
  margin-top: 8px;
  line-height: 1.35;
  text-wrap: balance;
}

.hero__next {
  margin-top: 14px;
}

/* Of two, the one for members only shows where both fit above the slope; the one everybody is invited to
   always does. In svh and not as a media query, or it would come and go with Safari's address bar. */
.hero__next li:not(:last-child) {
  max-height: clamp(0px, (100svh - 294px - 111.4vw) * 999, 60px);
  overflow: hidden;
}

.hero__next li:not(:last-child) .hero__event {
  padding-bottom: 8px;
}

.hero__event {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: inherit;
  line-height: 1.25;
  text-decoration: none;
}

.hero__event strong {
  display: block;
  font-size: 1.125rem;
  font-weight: 750;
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

/* the snow in the foreground turns into the page */
.hero__photo::after {
  content: '';
  position: absolute;
  inset: 78% 0 0;
  background: linear-gradient(rgb(255 255 255 / 0), #fff 55%);
  pointer-events: none;
}

.hero__shout {
  position: absolute;
  bottom: 62.5%;
  left: 15%;
  padding: 9px 14px 7px;
  border: 0;
  border-radius: 12px;
  background: #fff;
  color: var(--ink);
  font-size: 1.0625rem;
  font-weight: 750;
  line-height: 1.2;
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
  left: 26px;
  width: 16px;
  height: 11px;
  background: #fff;
  clip-path: polygon(0 0, 100% 0, 12% 100%);
}

@media (prefers-reduced-motion: no-preference) {
  .hero__shout {
    transform-origin: 34px calc(100% + 11px);
    animation: shout 0.45s 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) backwards;
  }

  .hero__shout:active {
    transform: scale(0.96);
  }

  @keyframes shout {
    from {
      opacity: 0;
      transform: scale(0.4);
    }
  }
}

/* From the tablet on, and on a phone held sideways, the photo stands on the right, and they point at the text */
@media (min-width: 760px), (orientation: landscape) and (max-height: 500px) {
  .hero {
    display: grid;
    grid-template: auto 1fr / 44fr 56fr;
    min-height: 0;
    height: min(calc(100svh - var(--nav-h)), 58vw, 900px);
    background: #fff;
    color: var(--ink);
  }

  .hero__top {
    padding: 24px 24px 0 var(--edge);
  }

  .hero__boot {
    font-size: 44px;
  }

  .hero__wordmark {
    font-size: 19px;
  }

  .hero__text {
    align-self: center;
    padding: 0 24px 24px var(--edge);
  }

  .hero__title {
    font-size: min(5.3vw, 4.55rem);
  }

  .hero__lead {
    margin-top: 16px;
    font-size: clamp(1.0625rem, 1.6vw, 1.375rem);
  }

  .hero__next {
    margin-top: clamp(18px, 2.6vw, 40px);
  }

  .hero__next li:not(:last-child) {
    max-height: none;
  }

  .hero__photo {
    grid-area: 1 / 2 / 3 / 3;
    height: auto;
    min-height: 0;
    margin: 0;
  }

  .hero__photo .rimg {
    position: absolute;
    inset: 0;
    -webkit-mask-image: none;
    mask-image: none;
  }

  .hero__photo::after {
    content: none;
  }

  /* where the mouth is, with the photo covering its box from 60% down */
  .hero__shout {
    bottom: calc(40% + 16.8vw);
    font-size: clamp(1.0625rem, 1.5vw, 1.375rem);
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
    font-size: 4.6vw;
  }

  .hero__lead {
    margin-top: 6px;
  }

  .hero__next {
    margin-top: 12px;
  }

  .hero__next li:not(:last-child) {
    display: none;
  }

  /* leaves room above their heads for the bubble */
  .hero__photo :deep(img) {
    object-position: 50% 54% !important;
  }

  .hero__shout {
    bottom: calc(46% + 12.3vw);
  }
}
</style>
