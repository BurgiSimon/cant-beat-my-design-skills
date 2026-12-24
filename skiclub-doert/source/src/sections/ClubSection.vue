<script setup>
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import SignPost from '@/components/SignPost.vue'
import BootIcon from '@/components/brand/BootIcon.vue'
import { chronicle, club } from '@/data/club.js'
import { photo } from '@/data/photos.js'

const founders = photo('gruender-bande')
</script>

<template>
  <section id="ueber-uns" class="section club on-dark" aria-labelledby="club-title">
    <div class="section__in club__in">
      <div class="club__text">
        <h2 id="club-title">Kei normale Skiclub.</h2>
        <p class="club__statement">
          {{ club.members }} Kollegen aus {{ club.dialectName }}, mit mehr Plausch als Ehrgeiz:
          keine Rennen, keine Ranglisten, kein Trainingsplan. Dafür Skitage, Feste, rund zweimal im
          Jahr eine eigene Bar&nbsp;– und ein Jass, den wir ernster nehmen als jede Piste.
        </p>
      </div>

      <SignPost class="club__signs" />

      <figure id="gruender" class="club__founders">
        <ResponsiveImage
          :image="founders"
          alt="Die acht Gründungsmitglieder stehen lachend hinter der schwarzen Skiclub-Kestenholz-Bande am Fussballplatz"
          sizes="(min-width: 760px) 60vw, 100vw"
        />
        <figcaption class="hand">Acht Kollegen, eine Idee, eine Bande.</figcaption>
      </figure>

      <div class="club__members">
        <h3>Von {{ club.founders }} auf {{ club.members }}</h3>
        <p>
          Die weissen Schuhe sind die Gründer, die grauen kamen dazu. Der gestrichelte wäre deiner.
        </p>
        <ol
          class="boots"
          role="list"
          :aria-label="`${club.members} Mitglieder, ein Platz ist frei`"
        >
          <li
            v-for="n in club.members"
            :key="n"
            :class="{ 'is-founder': n <= club.founders }"
            aria-hidden="true"
          >
            <BootIcon />
          </li>
          <li class="is-free">
            <a href="#mitmachen" class="hand">
              Du?<span class="visually-hidden"> Platz Nr. {{ club.members + 1 }} ist frei</span>
            </a>
          </li>
        </ol>
      </div>

      <ol class="club__chronicle" role="list" aria-label="Chronik">
        <li v-for="entry in chronicle" :key="entry.text">
          <strong class="display">{{ entry.year }}</strong>
          <span>{{ entry.text }}</span>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.club {
  background: var(--ink);
  color: #fff;
}

.club__statement {
  margin-top: 16px;
  font-size: 1.25rem;
  font-weight: 500;
  line-height: 1.38;
}

.club__signs {
  margin-top: 30px;
}

/* the post stands behind the photo */
.club__founders {
  position: relative;
  margin-inline: calc(var(--gutter) * -1);
}

.club__founders .rimg {
  height: auto;
  aspect-ratio: 4 / 3;
}

.club__founders figcaption {
  position: relative;
  width: fit-content;
  margin: -20px 0 0 var(--gutter);
  padding: 1px 16px 7px;
  background: var(--red);
  font-size: 1.625rem;
  rotate: -2deg;
}

.club__members {
  margin-top: 36px;
}

.club h3 {
  font-size: min(12vw, 3.75rem);
}

.club__members p {
  margin-top: 10px;
  color: var(--muted-on-dark);
}

.boots {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
  margin-top: 18px;
}

.boots li {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 9px;
  background: #24282e;
  color: #cfd5db;
  font-size: min(8vw, 2.5rem);
}

.boots .is-founder {
  background: #fff;
  color: var(--ink);
}

.boots .is-free {
  background: none;
  font-size: 1rem;
}

.boots a {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border: 2px dashed #ff7b6f;
  border-radius: inherit;
  color: #ff7b6f;
  padding-right: 2px;
  font-size: min(5.4vw, 1.5rem);
  text-decoration: none;
  rotate: -4deg;
}

.club__chronicle {
  display: grid;
  gap: 14px;
  margin-top: 40px;
}

.club__chronicle li {
  position: relative;
  display: grid;
  grid-template-columns: 6.6rem 1fr;
  align-items: baseline;
  padding-left: 28px;
  line-height: 1.4;
}

/* a red line with a gate for every year, and the last one is still to come */
.club__chronicle li::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 0;
  z-index: 1;
  width: 14px;
  height: 14px;
  border: 2.5px solid var(--red);
  border-radius: 50%;
  background: var(--ink);
}

.club__chronicle li:last-child::before {
  background: var(--red);
}

.club__chronicle li:not(:last-child)::after {
  content: '';
  position: absolute;
  inset: 12px auto -26px 6px;
  width: 2.5px;
  background: var(--red);
}

.club__chronicle strong {
  font-size: 1.5rem;
}

.club__chronicle span {
  color: #d5dade;
}

@media (min-width: 760px) {
  .club__in {
    display: grid;
    grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
    gap: clamp(56px, 7vw, 110px) clamp(32px, 6vw, 96px);
  }

  .club__text {
    align-self: center;
  }

  .club__statement {
    margin-top: 28px;
    font-size: clamp(1.375rem, 2.1vw, 1.875rem);
  }

  .club__signs {
    margin: 0;
  }

  .club__founders {
    align-self: start;
    margin: 0;
  }

  .club__founders figcaption {
    margin: -30px 0 0 clamp(14px, 2vw, 28px);
    font-size: clamp(1.25rem, 2.6vw, 2.25rem);
  }

  .club__members {
    margin: 0;
  }

  .boots li {
    font-size: min(3.6vw, 2.75rem);
  }

  .boots a {
    font-size: min(2.5vw, 1.75rem);
  }

  .club__chronicle {
    grid-column: 1 / -1;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    gap: 0;
    margin: 0;
  }

  .club__chronicle li {
    grid-template-columns: 1fr;
    gap: 6px;
    align-content: start;
    padding: 30px 24px 0 0;
  }

  .club__chronicle li::before {
    top: 0;
  }

  .club__chronicle li:not(:last-child)::after {
    inset: 6px 0 auto;
    width: auto;
    height: 2.5px;
  }
}
</style>
