<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted } from 'vue'
import EventEntry from '@/components/EventEntry.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import { useNow } from '@/composables/useNow.js'
import { PISTES, events, pendingEvents } from '@/data/events.js'
import { instagramUrl } from '@/data/club.js'
import { photo } from '@/data/photos.js'
import { splitByDate } from '@/utils/date.js'
import { downloadCalendar } from '@/utils/ics.js'

const now = useNow()
const agenda = computed(() => splitByDate(events, now.value))
const list = computed(() => [...agenda.value.upcoming, ...pendingEvents, ...agenda.value.past])
const nextId = computed(() => agenda.value.upcoming[0]?.id)

const grat = photo('skitag-grat')

/** Links to a single event (the first screen, shared links, calendar entries) open it, too. */
function openLinked() {
  const entry = document.getElementById(location.hash.slice(1))
  if (!entry?.matches('details')) return
  entry.open = true
  entry.scrollIntoView()
}

/** A second tap on the same link is no hashchange. */
function onClick(event) {
  const link = event.target.closest?.('a[href^="#anlass-"]')
  if (link) document.getElementById(link.hash.slice(1)).open = true
}

onMounted(async () => {
  window.addEventListener('hashchange', openLinked)
  document.addEventListener('click', onClick)
  // useNow has moved on from the day of the build by then, which may have closed the entry
  await nextTick()
  openLinked()
})

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', openLinked)
  document.removeEventListener('click', onClick)
})
</script>

<template>
  <section id="agenda" class="section agenda" aria-labelledby="agenda-title">
    <div class="agenda__head">
      <h2 id="agenda-title">Agenda</h2>
      <p>Jeder Anlass hat eine Pistenfarbe.</p>
      <ul class="agenda__key" role="list">
        <li v-for="(piste, id) in PISTES" :key="id">
          <i :class="`is-${id}`" />{{ piste.label }} {{ piste.level }}
        </li>
      </ul>
    </div>
    <div class="agenda__list">
      <p v-if="!agenda.upcoming.length" class="agenda__empty">
        Alles gefahren&nbsp;– die neuen Daten gibt’s nach der nächsten GV. Bis dahin halten wir dich
        auf
        <a :href="instagramUrl" target="_blank" rel="noopener">Instagram</a> auf dem Laufenden.
      </p>
      <EventEntry
        v-for="event in list"
        :key="event.id"
        :event="event"
        :now="now"
        :next="event.id === nextId"
      >
        <ResponsiveImage
          v-if="event.featured && agenda.upcoming.includes(event)"
          class="agenda__photo"
          :image="grat"
          alt="Skiclub-Mitglieder auf einem verschneiten Grat mit Bergpanorama"
          sizes="(min-width: 760px) 60vw, 100vw"
          position="50% 70%"
        />
      </EventEntry>
      <p v-if="agenda.upcoming.length" class="agenda__all needs-script">
        <button
          type="button"
          class="btn btn--quiet"
          @click="downloadCalendar(events, 'skiclub-kestenholz.ics')"
        >
          Ganze Agenda in den Kalender
        </button>
      </p>
    </div>
  </section>
</template>

<style scoped>
.agenda__key {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  margin-top: 6px;
  color: var(--muted);
  font-size: 1rem;
}

.agenda__key i {
  display: inline-block;
  width: 0.72em;
  height: 0.72em;
  margin-right: 0.35em;
  border-radius: 50%;
}

.is-blue {
  background: var(--piste-blue);
}

.is-red {
  background: var(--piste-red);
}

.is-black {
  background: var(--piste-black);
}

.is-yellow {
  background: var(--piste-yellow);
}

.agenda__list {
  margin-top: 18px;
}

.agenda__all {
  margin-top: 24px;
}

.agenda__empty {
  max-width: 34rem;
  padding-block: 8px 14px;
}

.agenda__photo {
  width: auto;
  height: auto;
  margin: 0 calc(var(--gutter) * -1);
  aspect-ratio: 16 / 10;
}

@media (min-width: 760px) {
  .agenda {
    display: grid;
    grid-template-columns: 4fr 7fr;
    gap: clamp(32px, 6vw, 96px);
  }

  .agenda__head {
    position: sticky;
    top: calc(var(--nav-h) + 40px);
    align-self: start;
  }

  .agenda__key {
    display: grid;
    margin-top: 14px;
  }

  .agenda__list {
    margin-top: -16px;
  }

  .agenda__photo {
    margin: 0;
    border-radius: 10px;
  }
}
</style>
