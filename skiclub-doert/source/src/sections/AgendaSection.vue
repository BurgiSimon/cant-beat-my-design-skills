<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted } from 'vue'
import EventTicket from '@/components/EventTicket.vue'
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
    <div class="section__in agenda__in">
      <div class="agenda__head">
        <h2 id="agenda-title">Agenda</h2>
        <p>
          Jeder Anlass hat eine Pistenfarbe, damit du weisst, worauf du dich einlässt. Antippen für
          mehr.
        </p>
        <ul class="agenda__key" role="list">
          <li v-for="(piste, id) in PISTES" :key="id">
            <i :class="`is-${id}`" />{{ piste.label }} {{ piste.level }}
          </li>
        </ul>
      </div>
      <div class="agenda__list">
        <p v-if="!agenda.upcoming.length" class="agenda__empty">
          Alles gefahren&nbsp;– die neuen Daten gibt’s nach der nächsten GV. Bis dahin halten wir
          dich auf
          <a :href="instagramUrl" target="_blank" rel="noopener">Instagram</a> auf dem Laufenden.
        </p>
        <div class="agenda__pile">
          <EventTicket
            v-for="event in list"
            :key="event.id"
            :event="event"
            :now="now"
            :next="event.id === nextId"
          >
            <div v-if="event.featured && agenda.upcoming.includes(event)" class="agenda__photo">
              <ResponsiveImage
                :image="grat"
                alt="Skiclub-Mitglieder auf einem verschneiten Grat mit Bergpanorama"
                sizes="(min-width: 760px) 60vw, 100vw"
                position="50% 70%"
              />
              <span v-if="event.sticker" class="agenda__sticker hand">{{ event.sticker }}</span>
            </div>
          </EventTicket>
        </div>
        <p v-if="agenda.upcoming.length" class="agenda__all needs-script">
          <button
            type="button"
            class="btn btn--line"
            @click="downloadCalendar(events, 'skiclub-kestenholz.ics')"
          >
            Ganze Agenda in den Kalender
          </button>
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.agenda {
  --ground: var(--snow);

  background: var(--ground);
}

.agenda__head p {
  margin-top: 14px;
}

.agenda__key {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 12px;
  font-size: 0.9375rem;
  font-weight: 600;
}

.agenda__key i {
  display: inline-block;
  width: 0.78em;
  height: 0.78em;
  margin-right: 0.4em;
  border-radius: 50%;
  background: var(--piste-blue);
}

.agenda__key .is-red {
  background: var(--piste-red);
}

.agenda__key .is-black {
  background: var(--piste-black);
}

.agenda__key .is-yellow {
  background: var(--piste-yellow);
}

.agenda__list {
  margin: 26px -6px 0;
}

.agenda__all {
  margin: 24px 6px 0;
}

.agenda__empty {
  max-width: 34rem;
  padding: 0 6px 24px;
}

.agenda__photo {
  position: relative;
  aspect-ratio: 16 / 10;
  margin: -20px -18px 4px;
}

.agenda__sticker {
  position: absolute;
  bottom: -12px;
  left: 14px;
  padding: 1px 16px 7px;
  background: var(--red);
  color: #fff;
  font-size: 2rem;
  rotate: -5deg;
}

@media (min-width: 760px) {
  .agenda__in {
    display: grid;
    grid-template-columns: minmax(0, 4fr) minmax(0, 7fr);
    gap: clamp(32px, 6vw, 96px);
  }

  .agenda__head {
    position: sticky;
    top: calc(var(--nav-h) + 48px);
    align-self: start;
  }

  .agenda__key {
    display: grid;
    margin-top: 20px;
    font-size: 1rem;
  }

  .agenda__list {
    margin: 0;
  }

  .agenda__all {
    margin: 32px 0 0;
  }

  .agenda__sticker {
    font-size: 2.5rem;
  }
}

/* together with the padding of the ticket */
@media (min-width: 900px) {
  .agenda__photo {
    margin: -28px -26px 6px;
  }

  .agenda__sticker {
    left: 26px;
  }
}
</style>
