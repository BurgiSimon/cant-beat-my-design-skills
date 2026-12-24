<script setup>
// The evening after: the fire, the tables, and one of them still free. Its sign has the number of the
// next member on it.
import AppIcon from '@/components/AppIcon.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import BootIcon from '@/components/brand/BootIcon.vue'
import { letItSnow } from '@/composables/useSnow.js'
import { club, instagramUrl } from '@/data/club.js'
import { photo } from '@/data/photos.js'

const wald = photo('herbst-wald')
</script>

<template>
  <footer class="footer on-dark">
    <div class="footer__photo">
      <ResponsiveImage
        :image="wald"
        alt="Ein Abend im Wald: Mitglieder stehen am Feuer, die Tische davor sind noch leer"
        sizes="100vw"
        position="50% 75.4%"
      />
      <span class="footer__sign display" aria-hidden="true">{{ club.members + 1 }}</span>
      <p class="footer__bye hand">Mer gseh üs uf de Pischte!</p>
    </div>
    <div class="footer__in">
      <button type="button" class="footer__boot" @click="letItSnow">
        <BootIcon />
        <span class="visually-hidden">Schneien lassen</span>
      </button>
      <p>
        Skiclub {{ club.place }}, seit {{ club.founded }}. <br />
        Keine Cookies, kein Tracking.
      </p>
      <a v-if="instagramUrl" :href="instagramUrl" target="_blank" rel="noopener">
        <AppIcon name="instagram" />
        <span class="visually-hidden">Skiclub Kestenholz auf Instagram (öffnet in neuem Tab)</span>
      </a>
      <figure>
        <blockquote class="hand">«Geil siter aui do gse!»</blockquote>
        <figcaption>Schlusswort der GV 2026</figcaption>
      </figure>
    </div>
  </footer>
</template>

<style scoped>
.footer {
  background: var(--ink);
  color: #fff;
}

.footer__photo {
  position: relative;
  aspect-ratio: 4 / 5;
  overflow: hidden;
}

.footer__photo::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    rgb(10 11 13 / 0.62),
    rgb(10 11 13 / 0.12) 34%,
    #0000 78%,
    var(--ink)
  );
}

.footer__bye {
  position: absolute;
  top: 22px;
  left: var(--gutter);
  z-index: 1;
  font-size: min(9.8vw, 4.5rem);
  rotate: -3deg;
}

/* stands on the table, like the number in a restaurant; the photo is cropped around that point */
.footer__sign {
  position: absolute;
  bottom: 24.4%;
  left: 70.4%;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  margin-bottom: 26px;
  border-radius: 50%;
  background: var(--red);
  font-size: 1.75rem;
}

.footer__sign::after {
  content: '';
  position: absolute;
  top: 100%;
  left: calc(50% - 1.5px);
  width: 3px;
  height: 27px;
  background: #e9e4df;
}

.footer__in {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 0 12px;
  align-items: center;
  padding: 16px var(--gutter) calc(env(safe-area-inset-bottom) + 30px);
  color: var(--muted-on-dark);
  font-size: 0.9375rem;
  line-height: 1.4;
}

.footer__boot {
  padding: 6px 4px 6px 0;
  border: 0;
  background: none;
  color: #fff;
  font-size: 44px;
  -webkit-tap-highlight-color: transparent;
}

.footer__boot:active {
  rotate: -8deg;
}

.footer__in a {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-right: -12px;
  color: #fff;
  font-size: 24px;
}

.footer figure {
  grid-column: 1 / -1;
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid rgb(255 255 255 / 0.2);
}

.footer blockquote {
  margin: 0;
  color: #fff;
  font-size: 2rem;
}

@media (min-width: 760px) {
  .footer__photo {
    height: min(62vw, 88svh);
    aspect-ratio: auto;
  }

  .footer__photo .rimg {
    position: absolute;
    inset: 0;
  }

  .footer__bye {
    top: 40px;
    left: var(--edge);
  }

  .footer__in {
    grid-template-columns: auto auto 1fr auto;
    gap: 0 24px;
    padding: 24px var(--edge) 48px;
    font-size: 1rem;
  }

  .footer__in a {
    grid-column: 4;
    grid-row: 1;
  }

  .footer figure {
    grid-column: 3;
    grid-row: 1;
    margin: 0;
    padding: 0;
    border: 0;
    text-align: right;
  }
}
</style>
