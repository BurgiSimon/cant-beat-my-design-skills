<script setup>
import AutoVideo from '@/components/AutoVideo.vue'
import PolaroidFrame from '@/components/PolaroidFrame.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import { photo } from '@/data/photos.js'
import kicker from '@/assets/media/kicker.mp4'
import kickerWebm from '@/assets/media/kicker.webm'
import kickerPoster from '@/assets/media/kicker-poster.jpg?format=webp&quality=75'
import powderRun from '@/assets/media/powder-run.mp4'
import powderRunWebm from '@/assets/media/powder-run.webm'
import powderRunPoster from '@/assets/media/powder-run-poster.jpg?format=webp&quality=75'
// Licence plate blurred, sound and metadata removed
import halberSkilift from '@/assets/media/halber-skilift.mp4'
import halberSkiliftWebm from '@/assets/media/halber-skilift.webm'
import halberSkiliftPoster from '@/assets/media/halber-skilift-poster.jpg?format=webp&quality=75'

const schanzenbau = photo('chestehouz-schanzenbau')
const feuer = photo('chestehouz-feuer')

/** The plate every lift has at its bottom station */
const plate = [
  ['Typ', 'Kofferraumlift'],
  ['Antrieb', '1 Peugeot'],
  ['Förderleistung', '4 Personen pro Fahrt'],
  ['Wartezeit', '0 Minuten'],
  ['Betrieb', 'nur bei Neuschnee'],
  ['Tarif', 'gratis'],
]
</script>

<template>
  <section id="heimspiel" class="section heimspiel" aria-labelledby="heimspiel-title">
    <div class="section__in heimspiel__in">
      <div class="heimspiel__text">
        <div class="heimspiel__stay">
          <h2 id="heimspiel-title">Kei Lift? <br />Kei Problem.</h2>
          <p>
            Skilifte in Kestenholz: null. Als im Januar 2026 trotzdem Neuschnee lag, haben wir die
            Ski aus dem Keller geholt, eine Schanze geschaufelt und einen halben Skilift
            improvisiert. Den Rest sind wir selber hochgelaufen.
          </p>
        </div>
      </div>

      <div class="heimspiel__table">
        <PolaroidFrame
          class="is-kicker"
          caption="Die Schanze. Handgeschaufelt."
          :tilt="-1.6"
          ratio="16 / 9"
        >
          <AutoVideo
            :src="kicker"
            :webm="kickerWebm"
            :poster="kickerPoster"
            name="Schanze"
            label="Mitglieder springen über die selbst geschaufelte Schanze"
          />
        </PolaroidFrame>
        <PolaroidFrame
          class="is-powder"
          caption="Pulverschnee in Chestehouz. Kein Witz."
          :tilt="2.4"
          ratio="9 / 15"
        >
          <AutoVideo
            :src="powderRun"
            :webm="powderRunWebm"
            :poster="powderRunPoster"
            name="Pulverschnee"
            label="Ein Mitglied zieht Schwünge in den Neuschnee einer Wiese in Kestenholz"
          />
        </PolaroidFrame>
        <PolaroidFrame class="is-digging" caption="Bauphase" :tilt="-3.5" ratio="1">
          <ResponsiveImage
            :image="schanzenbau"
            alt="Zwei Mitglieder schaufeln im Neuschnee eine Schanze"
            sizes="(min-width: 760px) 24vw, 44vw"
            position="62% 60%"
          />
        </PolaroidFrame>
        <PolaroidFrame class="is-fire" caption="Après-Ski" :tilt="2.8" ratio="1">
          <ResponsiveImage
            :image="feuer"
            alt="Gruppe am Feuer im verschneiten Kestenholz"
            sizes="(min-width: 760px) 26vw, 44vw"
            position="52% 60%"
          />
        </PolaroidFrame>
      </div>

      <article id="halber-skilift" class="lift on-dark" aria-labelledby="lift-title">
        <div class="lift__clip">
          <AutoVideo
            :src="halberSkilift"
            :webm="halberSkiliftWebm"
            :poster="halberSkiliftPoster"
            name="Halber Skilift"
            label="Ein Auto fährt auf einem verschneiten Feldweg vor, zwei Mitglieder sitzen mit ihren Ski im offenen Kofferraum"
          />
          <span class="lift__call hand" aria-hidden="true">Bitte einsteigen!</span>
        </div>
        <div class="lift__plate">
          <h3 id="lift-title">
            <span class="lift__number"><span class="visually-hidden">Anlage Nr. </span>½</span>
            Halber Skilift
          </h3>
          <p>
            Kein Lift im Dorf? Dann bauen wir uns einen&nbsp;– zumindest einen halben. Kollegen samt
            Ski in den Kofferraum, Klappe offen lassen, fertig.
          </p>
          <dl>
            <div v-for="[term, value] in plate" :key="term">
              <dt>{{ term }}</dt>
              <dd>{{ value }}</dd>
            </div>
          </dl>
          <p class="lift__warning">Nicht zur Nachahmung empfohlen.</p>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.heimspiel {
  background: var(--ice);
}

.heimspiel__text p {
  margin-top: 16px;
}

/* prints thrown on a table: they may lie on each other, but never on a face */
.heimspiel__table {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  margin-top: 28px;
}

.is-kicker {
  z-index: 1;
  grid-area: 1 / 1 / 2 / 25;
}

.is-powder {
  z-index: 2;
  grid-area: 2 / 1 / 4 / 14;
  align-self: start;
  margin: 2px 0 0 -4px;
}

.is-digging {
  grid-area: 2 / 14 / 3 / 25;
  align-self: start;
  margin: 14px -6px 0 2px;
}

.is-fire {
  z-index: 3;
  grid-area: 3 / 13 / 4 / 25;
  align-self: start;
  margin: -6px -4px 0 4px;
}

/* --- the plate --- */

.lift {
  margin-top: 40px;
  border-radius: 16px;
  overflow: hidden;
  background: var(--ink);
  color: #fff;
}

.lift__clip {
  position: relative;
  aspect-ratio: 4 / 5;
}

.lift__call {
  position: absolute;
  bottom: 12px;
  left: 16px;
  padding: 1px 14px 6px;
  border-radius: 14px 14px 14px 0;
  background: #fff;
  color: var(--ink);
  font-size: 1.75rem;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

.lift__plate {
  display: grid;
  gap: 16px;
  padding: 22px 18px 20px;
}

.lift h3 {
  display: flex;
  gap: 12px;
  align-items: center;
  font-size: min(11.5vw, 3.75rem);
}

.lift__number {
  display: grid;
  place-items: center;
  width: 1.15em;
  height: 1.15em;
  border-radius: 50%;
  background: var(--red);
  font-size: 0.86em;
}

.lift dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 18px;
}

.lift dl > div {
  padding-block: 9px 10px;
  border-top: 1px solid rgb(255 255 255 / 0.2);
  line-height: 1.3;
}

.lift dt {
  color: var(--muted-on-dark);
  font-size: 0.875rem;
}

.lift dd {
  font-weight: 650;
}

.lift__warning {
  color: var(--muted-on-dark);
  font-size: 0.9375rem;
}

@media (min-width: 760px) {
  .heimspiel__in {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: clamp(56px, 7vw, 110px) clamp(32px, 5vw, 80px);
  }

  .heimspiel__text p {
    margin-top: 24px;
  }

  .heimspiel__table {
    margin-top: 0;
  }

  .lift {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: 5fr 7fr;
    margin-top: 0;
    border-radius: 20px;
  }

  .lift__clip {
    aspect-ratio: auto;
    min-height: 520px;
  }

  .lift__plate {
    gap: 24px;
    align-content: center;
    padding: clamp(32px, 4.5vw, 72px);
  }

  .lift h3 {
    font-size: clamp(3rem, 5.4vw, 5rem);
  }

  .lift dl > div {
    padding-block: 13px;
  }
}

@media (min-width: 900px) {
  .lift__call {
    bottom: 22px;
    left: 26px;
    font-size: 2.25rem;
  }
}

/* goes along with the pile of polaroids, where there is room for both */
@media (min-width: 760px) and (min-height: 600px) {
  .heimspiel__stay {
    position: sticky;
    top: calc(var(--nav-h) + 48px);
  }
}
</style>
