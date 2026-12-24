<script setup>
// The table by the fire has seats left. The sign on it carries the number of the next member.
import PisteSign from '@/components/PisteSign.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import AppIcon from '@/components/AppIcon.vue'
import { club, contactLink } from '@/data/club.js'
import { photo } from '@/data/photos.js'

const wald = photo('herbst-wald')
const seat = club.members + 1
const contact = contactLink('Hoi Skiclub')
const support = contactLink('Gönner oder Sponsor')

const others = [
  {
    title: 'Gönnerin, Gönner',
    text: 'Der Skiclub soll auf eigenen Beinen stehen und finanziert sich über seine Anlässe\u00a0– und über Leute, die uns den Rücken stärken. Dafür gibt’s ewige Dankbarkeit, mindestens bis zur nächsten GV.',
  },
  {
    title: 'Sponsor',
    text: 'Für unsere neuen Club-Skijacken suchen wir noch einen Sponsor. Dein Logo fährt mit\u00a0– auf jeder Piste, an jedem Fest, in jedem Gruppenfoto.',
  },
]
</script>

<template>
  <section id="mitmachen" class="join" aria-labelledby="join-title">
    <div class="join__photo">
      <ResponsiveImage
        :image="wald"
        alt="Ein Abend im Wald: Mitglieder stehen am Feuer, die Tische davor sind noch leer"
        sizes="100vw"
        position="50% 75.4%"
      />
      <span class="join__sign"><PisteSign piste="red" :number="String(seat)" /></span>
      <h2 id="join-title">Platz Nr. {{ seat }} <br />isch no frei.</h2>
    </div>
    <div class="join__text">
      <div class="join__member">
        <p>
          Du bist {{ club.minAge }}+, fährst gern Ski&nbsp;– oder zumindest gern mit&nbsp;– und hast
          Lust auf Feste, Jass und gute Gesellschaft? Dann komm an einen Anlass und lern uns kennen.
          Wir sind die mit den Fleecejacken.
        </p>
        <p>Neue Mitglieder bekommen eine Mütze. Eine NEUE. <span>(GV-Beschluss 2026)</span></p>
        <a class="btn btn--light" :href="contact.href" v-bind="contact.attrs">
          <AppIcon v-if="contact.kind === 'instagram'" name="instagram" />
          {{ contact.kind === 'instagram' ? 'Schreib uns auf Instagram' : 'Meld di' }}
        </a>
      </div>
      <div v-for="other in others" :key="other.title" class="join__other">
        <h3>{{ other.title }}</h3>
        <p>{{ other.text }}</p>
      </div>
      <p>Interesse? <a :href="support.href" v-bind="support.attrs">Schreib uns.</a></p>
    </div>
  </section>
</template>

<style scoped>
.join {
  background: var(--dusk);
  color: #fff;
}

.join__photo {
  position: relative;
  aspect-ratio: 3 / 4;
}

.join__photo::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    rgb(16 11 8 / 0.72),
    rgb(16 11 8 / 0.3) 34%,
    transparent 48%,
    transparent 80%,
    var(--dusk)
  );
}

.join__photo h2 {
  position: absolute;
  top: 28px;
  left: var(--gutter);
  z-index: 1;
}

/* stands on the table, like the number in a restaurant; the photo is cropped around that point */
.join__sign {
  --piste-size: 50px;

  position: absolute;
  bottom: 24.6%;
  left: 70%;
  z-index: 1;
  padding-bottom: 30px;
}

.join__sign::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: calc(50% - 1.5px);
  width: 3px;
  height: 31px;
  background: #e9e4df;
}

.join__text {
  display: grid;
  gap: 28px;
  padding: 8px var(--gutter) 56px;
}

.join__member {
  display: grid;
  gap: 14px;
  justify-items: start;
}

.join__member span {
  white-space: nowrap;
}

.join__member .btn {
  margin-top: 6px;
}

.join__other {
  color: var(--dusk-text);
}

.join__other h3 {
  margin-bottom: 4px;
  color: #fff;
  font-size: 1.25rem;
}

@media (min-width: 760px) {
  .join {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
  }

  .join__photo {
    height: 100%;
    min-height: min(66vw, 860px);
    aspect-ratio: auto;
  }

  .join__photo .rimg {
    position: absolute;
    inset: 0;
  }

  .join__photo h2 {
    top: clamp(40px, 6vw, 88px);
    left: var(--edge);
  }

  .join__text {
    gap: 36px;
    max-width: 38rem;
    padding: 56px var(--gutter) 56px clamp(32px, 5vw, 80px);
  }
}
</style>
