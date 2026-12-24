<script setup>
import { ref } from 'vue'
import PhotoViewer from '@/components/PhotoViewer.vue'
import ResponsiveImage from '@/components/ResponsiveImage.vue'
import { club, instagramUrl } from '@/data/club.js'
import { gallery } from '@/data/photos.js'

const viewer = ref(null)
</script>

<template>
  <section id="galerie" class="section photos" aria-labelledby="photos-title">
    <h2 id="photos-title">So isch’s gsi.</h2>
    <ul class="photos__wall" role="list">
      <li v-for="(item, index) in gallery" :key="item.file" :class="item.size && `is-${item.size}`">
        <button
          type="button"
          :aria-label="`Foto öffnen: ${item.caption}`"
          @click="viewer.open(index)"
        >
          <ResponsiveImage
            :image="item"
            :alt="item.alt"
            :position="item.focus"
            :sizes="item.size ? '(min-width: 760px) 40vw, 67vw' : '(min-width: 760px) 20vw, 34vw'"
          />
        </button>
      </li>
    </ul>
    <p v-if="instagramUrl">
      Die neusten Fotos gibt’s auf Instagram:
      <a :href="instagramUrl" target="_blank" rel="noopener">@{{ club.contact.instagram }}</a>
    </p>
    <PhotoViewer ref="viewer" :photos="gallery" />
  </section>
</template>

<style scoped>
.photos__wall {
  display: grid;
  grid-auto-flow: dense;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  margin: 22px calc(var(--gutter) * -1) 0;
}

.photos__wall li {
  position: relative;
  aspect-ratio: 1;
}

.photos__wall .is-big {
  grid-area: span 2 / span 2;
}

.photos__wall .is-wide {
  grid-column: span 2;
  aspect-ratio: auto;
}

.photos__wall button {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

.photos > p {
  margin-top: 16px;
}

@media (min-width: 760px) {
  .photos__wall {
    grid-template-columns: repeat(6, 1fr);
    gap: 6px;
    margin: 32px 0 0;
  }
}
</style>
