<script setup>
// The traced boot is a long path. It is in the page once, every BootIcon only points to it.
import { BOOT_PATH, BOOT_VIEWBOX } from './brand-paths.js'
</script>

<template>
  <svg class="visually-hidden" width="0" height="0" aria-hidden="true" focusable="false">
    <symbol id="skiclub-boot" :viewBox="BOOT_VIEWBOX">
      <path :d="BOOT_PATH" fill="currentColor" />
    </symbol>
  </svg>
</template>
