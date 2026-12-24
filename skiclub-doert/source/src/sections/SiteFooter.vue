<script setup>
import BootIcon from '@/components/brand/BootIcon.vue'
import { club } from '@/data/club.js'
</script>

<template>
  <footer class="footer">
    <figure>
      <blockquote class="footer__bye">«Geil siter aui do gse!»</blockquote>
      <figcaption>Schlusswort der GV 2026</figcaption>
    </figure>
    <div class="footer__foot">
      <BootIcon class="footer__boot" />
      <p>
        Skiclub {{ club.place }}, seit {{ club.founded }}. <br />
        Keine Cookies, kein Tracking.
      </p>
    </div>
  </footer>
</template>

<style scoped>
.footer {
  padding: 0 var(--gutter) calc(env(safe-area-inset-bottom) + 32px);
  background: var(--dusk);
  color: #fff;
}

.footer__bye {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.footer figure {
  padding-top: 40px;
  border-top: 1px solid rgb(255 255 255 / 0.18);
}

.footer figcaption {
  margin-top: 4px;
  color: var(--dusk-text);
}

.footer__foot {
  display: flex;
  gap: 14px;
  align-items: center;
  margin-top: 28px;
  color: var(--dusk-text);
  font-size: 1rem;
  line-height: 1.4;
}

.footer__boot {
  flex: none;
  font-size: 44px;
}

@media (min-width: 760px) {
  .footer {
    padding-inline: var(--edge);
  }
}
</style>
