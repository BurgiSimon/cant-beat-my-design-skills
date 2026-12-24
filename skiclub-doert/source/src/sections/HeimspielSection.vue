<script setup>
import AutoVideo from '@/components/AutoVideo.vue'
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
</script>

<template>
  <section id="heimspiel" class="section heimspiel" aria-labelledby="heimspiel-title">
    <div class="heimspiel__text">
      <h2 id="heimspiel-title">Kei Lift? <br />Kei Problem.</h2>
      <p>
        Skilifte in Kestenholz: null. Als im Januar 2026 trotzdem Neuschnee lag, haben wir die Ski
        aus dem Keller geholt, eine Schanze geschaufelt und einen halben Skilift improvisiert.
        Après-Ski gab’s am Feuer.
      </p>
    </div>

    <figure class="heimspiel__kicker">
      <AutoVideo
        :src="kicker"
        :webm="kickerWebm"
        :poster="kickerPoster"
        name="Schanze"
        label="Mitglieder springen über die selbst geschaufelte Schanze"
      />
      <figcaption><strong>Die Schanze.</strong> Handgeschaufelt.</figcaption>
    </figure>

    <!-- To swipe on the phone; a keyboard can scroll it as well -->
    <ul class="heimspiel__strip" role="list" tabindex="0" aria-label="Der Tag in Bildern">
      <li id="halber-skilift">
        <div class="heimspiel__media">
          <AutoVideo
            :src="halberSkilift"
            :webm="halberSkiliftWebm"
            :poster="halberSkiliftPoster"
            name="Halber Skilift"
            label="Ein Auto fährt auf einem verschneiten Feldweg vor, zwei Mitglieder sitzen mit ihren Ski im offenen Kofferraum"
          />
        </div>
        <p>
          <strong>Der halbe Skilift.</strong> Kollegen samt Ski in den Kofferraum, Klappe offen
          lassen, fertig. Nicht zur Nachahmung empfohlen.
        </p>
      </li>
      <li>
        <div class="heimspiel__media">
          <AutoVideo
            :src="powderRun"
            :webm="powderRunWebm"
            :poster="powderRunPoster"
            name="Pulverschnee"
            label="Ein Mitglied zieht Schwünge in den Neuschnee einer Wiese in Kestenholz"
          />
        </div>
        <p><strong>Pulverschnee in Chestehouz.</strong> Kein Witz.</p>
      </li>
      <li>
        <div class="heimspiel__media">
          <ResponsiveImage
            :image="schanzenbau"
            alt="Zwei Mitglieder schaufeln im Neuschnee eine Schanze"
            sizes="(min-width: 760px) 30vw, 76vw"
            position="60% 50%"
          />
        </div>
        <p><strong>Schanzenbau,</strong> Chestehouzer Art.</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.heimspiel__kicker {
  margin: 24px calc(var(--gutter) * -1) 0;
}

.heimspiel__kicker .auto-video {
  height: auto;
  aspect-ratio: 16 / 9;
}

.heimspiel__kicker figcaption {
  padding: 12px var(--gutter) 0;
}

.heimspiel__strip {
  display: grid;
  grid-auto-columns: min(74vw, 320px);
  grid-auto-flow: column;
  gap: 10px;
  margin: 28px calc(var(--gutter) * -1) 0;
  padding-inline: var(--gutter);
  overflow-x: auto;
  scroll-padding-inline: var(--gutter);
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.heimspiel__strip::-webkit-scrollbar {
  display: none;
}

.heimspiel__strip li {
  scroll-snap-align: start;
}

.heimspiel__media {
  aspect-ratio: 9 / 15;
  border-radius: 10px;
  overflow: hidden;
}

.heimspiel__strip p {
  margin-top: 12px;
  padding-right: 8px;
  line-height: 1.4;
}

@media (min-width: 760px) {
  .heimspiel {
    display: grid;
    grid-template-columns: 5fr 7fr;
    gap: 48px clamp(32px, 6vw, 96px);
    align-items: center;
  }

  .heimspiel__kicker {
    margin: 0;
  }

  .heimspiel__kicker .auto-video {
    border-radius: 10px;
  }

  .heimspiel__kicker figcaption {
    padding-inline: 0;
  }

  /* room for all three: nothing to swipe */
  .heimspiel__strip {
    grid-column: 1 / -1;
    grid-template-columns: repeat(3, 1fr);
    grid-auto-flow: row;
    gap: clamp(16px, 2vw, 28px);
    margin: 0;
    padding: 0;
    overflow: visible;
  }

  .heimspiel__media {
    aspect-ratio: 3 / 4;
  }
}
</style>
