<script setup>
// One line of the agenda. A tap opens it; the event everybody is invited to is open from the start.
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import PisteSign from './PisteSign.vue'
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
const number = computed(() => (parts.value ? String(parts.value.day) : '?'))
const left = computed(() => countdownLabel(daysUntil(props.event.date, props.now)))

const shared = ref('')

async function share() {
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
    if (error.name !== 'AbortError') shared.value = 'Das hat nicht geklappt'
  }
}
</script>

<template>
  <details
    :id="`anlass-${props.event.id}`"
    class="entry"
    :class="{ 'is-past': past }"
    :open="props.event.featured && !past"
  >
    <summary>
      <PisteSign :piste="props.event.piste" :number="number" />
      <h3 class="entry__title">{{ props.event.title }}</h3>
      <span class="entry__who">{{ props.event.public ? 'für alle' : 'Mitglieder' }}</span>
      <span class="entry__when">
        {{ when
        }}<template v-if="props.next"
          >, <strong>{{ left }}</strong></template
        ><template v-else-if="past">, vorbei</template>
      </span>
      <AppIcon class="entry__chevron" name="chevron-down" />
    </summary>

    <div class="entry__body">
      <!-- a photo -->
      <slot />
      <p>
        {{ props.event.description }}
        {{ props.event.pisteNote }}
      </p>
      <dl>
        <div>
          <dt>Ort</dt>
          <dd>{{ props.event.location }}</dd>
        </div>
        <div v-for="[term, value] in props.event.facts" :key="term">
          <dt>{{ term }}</dt>
          <dd>{{ value }}</dd>
        </div>
      </dl>
      <p v-if="parts && !past" class="entry__actions needs-script">
        <button
          type="button"
          class="btn"
          @click="downloadCalendar([props.event], `${props.event.id}.ics`)"
        >
          In den Kalender
        </button>
        <button type="button" class="btn btn--quiet" @click="share">Teilen</button>
        <span class="entry__status" role="status">{{ shared }}</span>
      </p>
    </div>
  </details>
</template>

<style scoped>
.entry {
  border-bottom: 1px solid var(--line);
}

.entry summary {
  display: grid;
  grid-template-columns: auto 1fr auto 20px;
  grid-template-rows: auto auto;
  gap: 3px 14px;
  align-content: center;
  min-height: 84px;
  padding-block: 14px;
  cursor: pointer;
  list-style: none;
  -webkit-tap-highlight-color: transparent;
}

.entry summary::-webkit-details-marker {
  display: none;
}

.entry summary .piste {
  grid-row: 1 / 3;
  align-self: center;
}

.entry__title {
  align-self: end;
  font-size: 1.25rem;
  line-height: 1.15;
}

.entry__when {
  grid-column: 2 / 4;
  color: var(--muted);
  font-size: 1rem;
  line-height: 1.25;
}

.entry__when strong {
  color: var(--ink);
}

.entry__who {
  align-self: end;
  color: var(--muted);
  font-size: 0.9375rem;
  line-height: 1.25;
}

.entry__chevron {
  grid-area: 1 / 4 / 3 / 5;
  align-self: center;
  color: var(--muted);
  font-size: 16px;
}

.entry[open] .entry__chevron {
  grid-area: 1 / 4 / 3 / 5;
  align-self: center;
  transform: scaleY(-1);
}

.entry__body {
  display: grid;
  gap: 16px;
  padding: 2px 0 26px;
}

.entry__body dl {
  display: grid;
  gap: 4px;
}

.entry__body dl > div {
  display: grid;
  grid-template-columns: 6.4rem 1fr;
}

.entry__body dt {
  color: var(--muted);
}

.entry__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.entry__status:empty {
  display: none;
}

.is-past .piste {
  opacity: 0.55;
}

.is-past .entry__title {
  color: var(--muted);
}

@media (min-width: 760px) {
  .entry__body {
    padding-left: 66px;
  }
}
</style>
