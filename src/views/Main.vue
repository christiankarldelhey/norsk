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
import { useListingSearch } from '../composables/useListingSearch';
import { useShareableUrlState } from '../composables/useShareableUrlState';
import { useMapStore } from '../store/mapStore';
import { useMobile } from '../composables/useMobile';
import { filterListingsByViewport } from '@/utils/listings';

const { isMobile } = useMobile();
const mapStore = useMapStore();
const { jobPostings, rentalListings } = useListings();
const { isSearchActive, searchResults } = useListingSearch();
useShareableUrlState();

const viewportJobPostings = computed(() => filterListingsByViewport(jobPostings.value, mapStore.viewportBounds));
const viewportRentalListings = computed(() => filterListingsByViewport(rentalListings.value, mapStore.viewportBounds));

const visibleListings = computed(() => {
  if (isSearchActive.value) return searchResults.value;
  return [
    ...(mapStore.visibleCategories.employment ? jobPostings.value : []),
    ...(mapStore.visibleCategories.rental ? rentalListings.value : []),
  ];
});

let fitSearchResultsTimeout: ReturnType<typeof setTimeout> | undefined;

const fitMapToSearchResults = () => {
  if (!isSearchActive.value || !searchResults.value.length) return;

  const latitudes = searchResults.value.map((listing) => listing.location.latitude);
  const longitudes = searchResults.value.map((listing) => listing.location.longitude);
  const south = Math.min(...latitudes);
  const north = Math.max(...latitudes);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);
  const center: [number, number] = [(south + north) / 2, (west + east) / 2];

  if (searchResults.value.length === 1 || (south === north && west === east)) {
    mapStore.triggerFlyTo(center, 12);
    return;
  }

  mapStore.triggerFlyTo(center, undefined, [west, south, east, north]);
};

watch(isSearchActive, (active) => {
  if (active) mapStore.setSidebarExpanded(true);
});

watch(searchResults, () => {
  if (fitSearchResultsTimeout) clearTimeout(fitSearchResultsTimeout);
  fitSearchResultsTimeout = setTimeout(fitMapToSearchResults, 160);
}, { flush: 'post' });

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
    :open="true"
    :default-open="true"
    style="--sidebar-width: 35rem;">
    <NorskSidebar
      :job-postings="viewportJobPostings"
      :rental-listings="viewportRentalListings" />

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
      :job-postings="viewportJobPostings"
      :rental-listings="viewportRentalListings"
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
