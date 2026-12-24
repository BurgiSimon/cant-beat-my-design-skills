<script setup>
// White frame with room for a line underneath. Whatever is in it comes through the slot.
const props = defineProps({
  caption: { type: String, required: true },
  /** How crooked it hangs, in degrees */
  tilt: { type: Number, default: 0 },
  /** Shape of the picture, as in CSS */
  ratio: { type: String, default: '1' },
})
</script>

<template>
  <figure
    class="polaroid lands"
    :style="{ '--tilt': `${props.tilt}deg`, '--land': `${-props.tilt * 2.5}deg` }"
  >
    <div class="polaroid__picture" :style="{ aspectRatio: props.ratio }"><slot /></div>
    <figcaption class="hand">{{ props.caption }}</figcaption>
  </figure>
</template>

<style scoped>
.polaroid {
  --pad: 9px;

  position: relative;
  padding: var(--pad) var(--pad) 0;
  border-radius: 2px;
  background: #fdfdfb;
  color: var(--ink);
  box-shadow:
    0 0 0 0.5px rgb(10 11 13 / 0.08),
    0 1px 2px rgb(10 11 13 / 0.14),
    0 14px 26px -12px rgb(10 11 13 / 0.45);
  transform: rotate(var(--tilt));
}

.polaroid__picture {
  position: relative;
  overflow: hidden;
  background: #c9ced3;
}

.polaroid figcaption {
  display: grid;
  place-items: center;
  min-height: 52px;
  padding: 6px 4px 11px;
  text-align: center;
  text-wrap: balance;
}

@media (min-width: 760px) {
  .polaroid {
    --pad: 14px;
  }

  .polaroid figcaption {
    min-height: 72px;
    padding-block: 10px 16px;
  }
}
</style>
