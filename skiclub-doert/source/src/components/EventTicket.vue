<script setup>
// A day pass. Closed it shows its coloured header only and lies in the pile like in the phone's wallet;
// a tap pulls it out. The event everybody is invited to is out from the start.
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { PISTES } from '@/data/events.js'
import { barcode } from '@/utils/barcode.js'
import { countdownLabel, dateParts, daysUntil } from '@/utils/date.js'
import { downloadCalendar } from '@/utils/ics.js'
import { parsePlace } from '@/utils/place.js'

const props = defineProps({
  event: { type: Object, required: true },
  now: { type: Date, required: true },
  /** The next one in the calendar: says how many days are left */
  next: { type: Boolean, default: false },
})

const parts = computed(() => props.event.date && dateParts(props.event.date))
const past = computed(() => props.event.date && daysUntil(props.event.date, props.now) < 0)
const when = computed(() => parts.value?.short ?? props.event.when)
const left = computed(() => countdownLabel(daysUntil(props.event.date, props.now)))
const piste = computed(() => PISTES[props.event.piste])
const info = computed(() => {
  const who = props.event.public ? 'Für alle' : 'Mitglieder'
  if (past.value) return who
  if (props.next) return `${who}, ${left.value}`
  return parsePlace(props.event.location) ? `${who}, ${props.event.location}` : who
})

const code = computed(() => barcode(props.event.id, 64))
const serial = computed(() => `SCK ${props.event.date?.replaceAll('-', '') ?? 'OHNE DATUM'}`)

const shared = ref('')

async function share() {
  shared.value = ''
  const url = `${location.origin}${location.pathname}#anlass-${props.event.id}`
  const { title, date, location: place } = props.event
  const where = parsePlace(place) ? `, ${place}` : ''
  const text = `${title}, ${when.value} ${date.slice(0, 4)}${where}`
  try {
    if (navigator.share) await navigator.share({ title: 'Skiclub Kestenholz', text, url })
    else {
      await navigator.clipboard.writeText(`${text}: ${url}`)
      shared.value = 'Link kopiert'
      setTimeout(() => (shared.value = ''), 2500)
    }
  } catch (error) {
    // closed without choosing, or tapped twice
    if (['AbortError', 'InvalidStateError'].includes(error.name)) return
    shared.value = 'Das hat nicht geklappt'
  }
}
</script>

<template>
  <details
    :id="`anlass-${props.event.id}`"
    class="ticket lands"
    :class="[`is-${props.event.piste}`, { 'is-past': past }]"
    :open="props.event.featured && !past"
  >
    <summary>
      <span class="ticket__day display" aria-hidden="true">{{ parts?.day ?? '?' }}</span>
      <span class="ticket__month" aria-hidden="true">
        <template v-if="parts">{{ parts.weekday }}<br />{{ parts.month }}</template>
        <template v-else>{{ props.event.soon[0] }}<br />{{ props.event.soon[1] }}</template>
      </span>
      <h3 class="ticket__title">
        <span class="visually-hidden">{{ when }}: </span>{{ props.event.title }}
      </h3>
      <span class="ticket__info"
        >{{ info }}<span v-if="past" class="ticket__over">, vorbei</span></span
      >
      <AppIcon class="ticket__chevron" name="chevron-down" />
      <span v-if="past" class="ticket__stamp display" aria-hidden="true">entwertet</span>
    </summary>

    <div class="ticket__body">
      <!-- a photo -->
      <slot />
      <p>{{ props.event.description }}</p>
      <p class="ticket__note hand">{{ props.event.pisteNote }}</p>
      <dl>
        <div>
          <dt>Piste</dt>
          <dd><i class="dot" />{{ piste.label }}, {{ piste.level }}</dd>
        </div>
        <div>
          <dt>Ort</dt>
          <dd>{{ props.event.location }}</dd>
        </div>
        <div v-for="[term, value] in props.event.facts" :key="term">
          <dt>{{ term }}</dt>
          <dd>{{ value }}</dd>
        </div>
      </dl>
      <p v-if="parts && !past" class="ticket__actions needs-script">
        <button
          type="button"
          class="btn"
          @click="downloadCalendar([props.event], `${props.event.id}.ics`)"
        >
          In den Kalender
        </button>
        <button type="button" class="btn btn--line" @click="share">Teilen</button>
        <span class="ticket__status" role="status">{{ shared }}</span>
      </p>
      <div class="ticket__code" aria-hidden="true">
        <svg :viewBox="`0 0 ${code.width} 10`" preserveAspectRatio="none">
          <rect v-for="bar in code.bars" :key="bar.x" :x="bar.x" :width="bar.width" height="10" />
        </svg>
        <span>{{ serial }}</span>
      </div>
    </div>
  </details>
</template>

<style scoped>
.ticket {
  --lap: 16px;
  --head: 70px;
  --color: var(--piste-blue);
  --on: #fff;
  --land: 1.5deg;

  position: relative;
  border-radius: var(--lap);
  background: var(--color);
  color: var(--on);
  box-shadow: 0 -5px 14px -6px rgb(10 11 13 / 0.4);
}

/* An open one lies still: its link has to know where it is going to be, and it is there to be read */
.ticket[open] {
  animation: none;
}

/* they lie on top of each other, each with its rounded head on the foot of the one before */
.ticket:not(:last-child) {
  margin-bottom: calc(var(--lap) * -1);
}

.is-red {
  --color: var(--piste-red);
}

.is-black {
  --color: var(--piste-black);
}

.is-yellow {
  --color: var(--piste-yellow);
  --on: var(--ink);
}

.ticket summary {
  position: relative;
  display: grid;
  grid-template-columns: 42px 48px minmax(0, 1fr) 18px;
  grid-template-rows: auto auto;
  gap: 5px 0;
  align-content: center;
  min-height: calc(var(--head) + var(--lap));
  padding: 8px 14px calc(var(--lap) + 8px);
  cursor: pointer;
  list-style: none;
  -webkit-tap-highlight-color: transparent;
}

.ticket:last-child summary,
.ticket[open] summary {
  min-height: var(--head);
  padding-bottom: 8px;
}

.ticket summary::-webkit-details-marker {
  display: none;
}

.ticket summary:focus-visible {
  outline: 3px solid currentcolor;
  outline-offset: -7px;
  border-radius: var(--lap);
}

.ticket__day {
  grid-row: 1 / 3;
  align-self: center;
  justify-self: center;
  font-size: 2.875rem;
}

.ticket__month {
  grid-row: 1 / 3;
  align-self: center;
  padding-left: 5px;
  font-size: 0.8125rem;
  font-weight: 700;
  line-height: 1.15;
  white-space: nowrap;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

.ticket__title {
  align-self: end;
  padding-left: 8px;
  font-size: min(5.8vw, 1.75rem);
}

.ticket__info {
  grid-column: 3;
  padding-left: 8px;
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.15;
}

.ticket__chevron {
  grid-area: 1 / 4 / 3 / 5;
  align-self: center;
  font-size: 15px;
}

.ticket[open] .ticket__chevron {
  transform: scaleY(-1);
}

.ticket__body {
  position: relative;
  display: grid;
  gap: 14px;
  padding: 20px 18px calc(var(--lap) + 18px);
  border-radius: 0 0 var(--lap) var(--lap);
  background: var(--paper);
  color: var(--ink);
}

/* where it tears off */
.ticket__body::before {
  content: '';
  position: absolute;
  inset: -1px 0 auto;
  z-index: 1;
  border-top: 2px dashed var(--paper);
}

.ticket__body::after {
  content: '';
  position: absolute;
  inset: -9px -9px auto;
  z-index: 1;
  height: 18px;
  background:
    radial-gradient(circle at 9px 9px, var(--ground) 8.5px, #0000 9px) left / 18px 18px no-repeat,
    radial-gradient(circle at 9px 9px, var(--ground) 8.5px, #0000 9px) right / 18px 18px no-repeat;
  pointer-events: none;
}

.ticket__note {
  color: var(--red-dark);
  font-size: 1.625rem;
}

.ticket dl {
  display: grid;
  gap: 5px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.ticket dl > div {
  display: grid;
  grid-template-columns: minmax(calc(6.6rem - 12px), auto) 1fr;
  column-gap: 12px;
  line-height: 1.35;
}

.ticket dt {
  color: var(--muted);
}

.ticket dd {
  font-weight: 600;
}

.dot {
  display: inline-block;
  width: 0.72em;
  height: 0.72em;
  margin-right: 0.45em;
  border-radius: 50%;
  background: var(--color);
}

.ticket__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ticket__status:empty {
  display: none;
}

.ticket__code {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-top: 4px;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.ticket__code svg {
  width: 100%;
  height: 26px;
}

/* over: grey like an old ticket in the jacket */
.is-past {
  background: #c9d0d6;
  color: #3f4750;
}

.ticket__stamp {
  position: absolute;
  top: 37px; /* beside the second line, so the title stays readable */
  right: 42px;
  padding: 4px 7px 3px;
  border: 2px solid var(--red-dark);
  border-radius: 4px;
  color: var(--red-dark);
  font-size: 1rem;
  rotate: -5deg;
}

/* the stamp says it already, but not aloud */
@media (min-width: 360px) {
  .ticket__over {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .ticket[open] .ticket__body {
    animation: pull 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  @keyframes pull {
    from {
      clip-path: inset(0 -10px 60%);
    }

    to {
      clip-path: inset(-10px -10px 0);
    }
  }
}

@media (max-width: 359px) {
  .ticket summary {
    grid-template-columns: 36px 44px minmax(0, 1fr) 16px;
    padding-inline: 10px;
  }

  .ticket__day {
    font-size: 2.375rem;
  }

  .ticket__month {
    font-size: 0.75rem;
  }

  .ticket__stamp {
    display: none;
  }
}

@media (min-width: 900px) {
  .ticket {
    --head: 92px;
  }

  .ticket summary {
    grid-template-columns: 58px 52px minmax(0, 1fr) 24px;
    padding-inline: 26px;
  }

  .ticket__day {
    font-size: 4rem;
  }

  .ticket__month {
    padding-left: 8px;
    font-size: 1rem;
  }

  .ticket__title {
    padding-left: 24px;
    font-size: clamp(1.625rem, 3.2vw, 2.375rem);
  }

  .ticket__info {
    padding-left: 24px;
    font-size: 1.0625rem;
  }

  .ticket__stamp {
    top: 47px;
    right: 70px;
    font-size: 1.375rem;
  }

  .ticket__body {
    gap: 18px;
    padding: 28px 26px calc(var(--lap) + 26px);
  }

  .ticket__note {
    font-size: 2rem;
  }
}
</style>
