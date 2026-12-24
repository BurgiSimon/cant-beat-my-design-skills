<script setup>
import BootSymbol from '@/components/brand/BootSymbol.vue'
import HeroSection from '@/sections/HeroSection.vue'
import SectionNav from '@/sections/SectionNav.vue'
import AgendaSection from '@/sections/AgendaSection.vue'
import HeimspielSection from '@/sections/HeimspielSection.vue'
import ClubSection from '@/sections/ClubSection.vue'
import PhotosSection from '@/sections/PhotosSection.vue'
import JoinSection from '@/sections/JoinSection.vue'
import SiteFooter from '@/sections/SiteFooter.vue'
</script>

<template>
  <BootSymbol />
  <a class="skip-link" href="#agenda">Direkt zur Agenda</a>
  <main>
    <HeroSection />
    <SectionNav />
    <AgendaSection />
    <HeimspielSection />
    <ClubSection />
    <PhotosSection />
    <JoinSection />
  </main>
  <SiteFooter />
</template>
