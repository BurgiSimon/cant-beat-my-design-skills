<script setup>
import { ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import PhotoViewer from '@/components/PhotoViewer.vue'
import PolaroidFrame from '@/components/PolaroidFrame.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import { club, instagramUrl } from '@/data/club.js'
import { gallery } from '@/data/photos.js'

const viewer = ref(null)

/** Nobody hangs photos straight. In turn, so that neighbours never lean the same way. */
const TILTS = [-2.2, 1.6, 0.9, -1.4, 2.4, -0.8, 1.8]
</script>

<template>
  <section id="galerie" class="section photos" aria-labelledby="photos-title">
    <div class="section__in">
      <h2 id="photos-title">So isch’s gsi.</h2>
      <ul class="photos__wall" role="list">
        <li
          v-for="(item, index) in gallery"
          :key="item.file"
          :class="item.size && `is-${item.size}`"
        >
          <button type="button" @click="viewer.open(index)">
            <span class="visually-hidden">Foto öffnen: </span>
            <PolaroidFrame
              :caption="item.caption"
              :tilt="TILTS[index % TILTS.length] * (item.size ? 0.5 : 1)"
              :ratio="item.size ? '3 / 2' : '1'"
            >
              <ResponsiveImage
                :image="item"
                :alt="item.alt"
                :position="item.focus"
                :sizes="
                  item.size ? '(min-width: 760px) 46vw, 92vw' : '(min-width: 760px) 23vw, 46vw'
                "
              />
            </PolaroidFrame>
          </button>
        </li>
      </ul>
      <p v-if="instagramUrl" class="photos__more">
        <span class="hand">Das war längst nicht alles.</span>
        <a class="btn" :href="instagramUrl" target="_blank" rel="noopener">
          <AppIcon name="instagram" />@{{ club.contact.instagram }}
        </a>
      </p>
      <PhotoViewer ref="viewer" :photos="gallery" />
    </div>
  </section>
</template>

<style scoped>
.photos {
  background: var(--snow);
}

.photos__wall {
  display: grid;
  grid-auto-flow: dense;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 6px;
  margin: 26px -8px 0;
}

.photos__wall .is-wide {
  grid-column: span 2;
}

.photos__wall button {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.photos__wall .polaroid {
  --pad: 7px;
}

.photos__wall :deep(figcaption) {
  min-height: 60px;
  font-size: 1.3125rem;
  line-height: 0.98;
}

.photos__wall .is-wide :deep(figcaption) {
  min-height: 48px;
  font-size: 1.5rem;
}

@media (max-width: 359px) {
  .photos__wall :deep(figcaption) {
    -webkit-text-size-adjust: 100%;
    text-size-adjust: 100%;
  }
}

.photos__more {
  display: grid;
  gap: 12px;
  justify-items: center;
  margin-top: 34px;
  text-align: center;
}

.photos__more .hand {
  font-size: 1.875rem;
}

@media (min-width: 760px) {
  .photos__wall {
    grid-template-columns: repeat(4, 1fr);
    gap: 22px 18px;
    margin: 56px 0 0;
  }

  .photos__wall .polaroid {
    --pad: 11px;
  }

  /* as high as its neighbours */
  .photos__wall .is-wide :deep(.polaroid__picture) {
    aspect-ratio: 2.09 !important;
  }

  .photos__wall button {
    transition: scale 0.25s;
  }

  .photos__wall button:hover {
    scale: 1.03;
  }

  .photos__wall :deep(figcaption),
  .photos__wall .is-wide :deep(figcaption) {
    min-height: 76px;
    font-size: clamp(1.375rem, 1.9vw, 1.75rem);
  }

  .photos__more {
    margin-top: 64px;
  }
}
</style>
