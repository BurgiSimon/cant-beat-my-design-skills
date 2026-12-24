<script setup>
import AppIcon from '@/components/AppIcon.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import { chronicle, club } from '@/data/club.js'
import { photo } from '@/data/photos.js'

const founders = photo('gruender-bande')

const facts = [
  ['Gegründet', club.founded],
  ['Gründer', club.founders],
  ['Mitglieder', club.members],
  ['Skitage pro Saison', '2–3'],
  ['Skilifte in Kestenholz', '0'],
  ['Skilifte, Eigenbau', '½'],
]
</script>

<template>
  <section id="ueber-uns" class="section club" aria-labelledby="club-title">
    <div class="club__text">
      <h2 id="club-title">Kei normale Skiclub.</h2>
      <p class="club__statement">
        Keine Rennen, keine Ranglisten, kein Trainingsplan. Dafür Skitage, Feste, rund zweimal im
        Jahr eine eigene Bar&nbsp;– und ein Jass, den wir ernster nehmen als jede Piste.
      </p>
    </div>
    <figure id="gruender" class="club__founders">
      <ResponsiveImage
        :image="founders"
        alt="Die acht Gründungsmitglieder stehen lachend hinter der schwarzen Skiclub-Kestenholz-Bande am Fussballplatz"
        sizes="(min-width: 760px) 60vw, 100vw"
      />
      <figcaption>Die acht Gründer hinter unserer Bande beim Sportplatz.</figcaption>
    </figure>
    <div class="club__facts">
      <dl>
        <div v-for="[term, value] in facts" :key="term">
          <dt>{{ term }}</dt>
          <dd>{{ value }}</dd>
        </div>
      </dl>
      <details class="club__chronicle">
        <summary>Chronik <AppIcon name="chevron-down" /></summary>
        <ol role="list">
          <li v-for="entry in chronicle" :key="entry.text">
            <strong>{{ entry.year }}</strong>
            <span>{{ entry.text }}</span>
          </li>
        </ol>
      </details>
    </div>
  </section>
</template>

<style scoped>
.club__statement {
  font-size: 1.25rem;
  font-weight: 500;
  line-height: 1.35;
}

.club__founders {
  margin: 24px calc(var(--gutter) * -1) 0;
}

.club__founders .rimg {
  height: auto;
  aspect-ratio: 4 / 3;
}

.club__founders figcaption {
  padding: 10px var(--gutter) 0;
  color: var(--muted);
  font-size: 1rem;
}

.club__facts {
  margin-top: 22px;
}

.club__facts dl > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-block: 9px 7px;
  border-bottom: 1px solid var(--line);
}

.club__facts dd {
  font-size: 1.25rem;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}

.club__chronicle summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 50px;
  font-weight: 700;
  cursor: pointer;
  list-style: none;
}

.club__chronicle summary::-webkit-details-marker {
  display: none;
}

.club__chronicle .app-icon {
  width: 20px;
  height: 20px;
  color: var(--muted);
}

.club__chronicle[open] .app-icon {
  transform: scaleY(-1);
}

.club__chronicle li {
  display: grid;
  grid-template-columns: 5.4rem 1fr;
  padding-bottom: 12px;
  line-height: 1.4;
}

@media (min-width: 760px) {
  .club {
    display: grid;
    grid-template: auto 1fr / 5fr 7fr;
    gap: 0 clamp(32px, 6vw, 96px);
  }

  .club__founders {
    grid-area: 1 / 2 / 3 / 3;
    margin: 0;
  }

  .club__founders .rimg {
    border-radius: 10px;
  }

  .club__founders figcaption {
    padding-inline: 0;
  }
}
</style>
