<script setup lang="ts">
import { computed, watch } from 'vue';
import SearchBar from '../components/SearchBar.vue';
import WorldMap from '../components/WorldMap.vue';
import NorskSidebar from '../components/NorskSidebar.vue';
import MobileMenu from '../components/MobileMenu.vue';
import MobileListingDetail from '../components/MobileListingDetail.vue';
import MobileOptions from '../components/MobileOptions.vue';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useListings } from '../composables/useListings';
import { useMapStore } from '../store/mapStore';
import { useMobile } from '../composables/useMobile';

const { isMobile } = useMobile();
const mapStore = useMapStore();
const { jobPostings, rentalListings } = useListings();

const visibleListings = computed(() => [
  ...(mapStore.visibleCategories.employment ? jobPostings.value : []),
  ...(mapStore.visibleCategories.rental ? rentalListings.value : []),
]);

watch(isMobile, (mobile) => {
  mapStore.setSidebarExpanded(!mobile);
}, { immediate: true });

const closeMobileMenu = () => {
  mapStore.setSidebarExpanded(false);
};

const closeMobileDetail = () => {
  mapStore.closeDetail();
};
</script>

<template>
  <SidebarProvider
    :open="!isMobile && mapStore.sidebarExpanded"
    :default-open="true"
    style="--sidebar-width: 35rem;">
    <NorskSidebar
      :job-postings="jobPostings"
      :rental-listings="rentalListings" />

    <SearchBar />

    <main class="relative h-screen w-full overflow-hidden">
      <WorldMap :listings="visibleListings" />
    </main>

    <MobileListingDetail
      v-if="isMobile && mapStore.mobileDetailOpen"
      :open="mapStore.mobileDetailOpen"
      @update:open="closeMobileDetail" />

    <MobileMenu
      v-if="isMobile"
      :open="mapStore.sidebarExpanded"
      :job-postings="jobPostings"
      :rental-listings="rentalListings"
      @update:open="closeMobileMenu" />
  </SidebarProvider>

  <div v-if="isMobile" class="fixed bottom-0 z-100001 h-14 w-full bg-white/95 p-2 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur">
    <MobileOptions />
  </div>
</template>

<style scoped>
:deep(div[role='dialog'][data-state='open']) {
  z-index: 100000 !important;
  position: fixed !important;
}

:deep(div[data-aria-hidden='true'][data-state='open']) {
  z-index: 9999 !important;
}
</style>
