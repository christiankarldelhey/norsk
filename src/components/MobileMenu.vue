<script setup lang="ts">
import { computed } from 'vue';
import { Briefcase, Home, Search, XIcon } from 'lucide-vue-next';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import ListingList from './ListingList.vue';
import SearchResultsList from './SearchResultsList.vue';
import { useListingSearch } from '../composables/useListingSearch';
import { useMapStore } from '../store/mapStore';
import type { JobPosting, ListingCategory, NorskListing, RentalListing } from '@/types/norsk';

const props = defineProps<{
  jobPostings: JobPosting[];
  rentalListings: RentalListing[];
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [];
}>();

const mapStore = useMapStore();
const {
  activeQuery,
  hasVisibleSearchScope,
  isSearchActive,
  searchResults,
} = useListingSearch();

const categoryOrder: ListingCategory[] = ['employment', 'rental'];

const visibleCategoryOptions = computed(() => {
  return categoryOrder.filter((category) => mapStore.visibleCategories[category]);
});

const showCategorySwitch = computed(() => visibleCategoryOptions.value.length === 2);
const singleVisibleCategory = computed(() => visibleCategoryOptions.value.length === 1 ? visibleCategoryOptions.value[0] : null);
const hasVisibleCategories = computed(() => visibleCategoryOptions.value.length > 0);

const activeListings = computed<NorskListing[]>(() => {
  if (!mapStore.visibleCategories[mapStore.selectedCategory]) return [];
  return mapStore.selectedCategory === 'employment' ? props.jobPostings : props.rentalListings;
});

const openDetail = (listing: NorskListing) => {
  mapStore.openMobileListing(listing);
};
</script>

<template>
  <div class="mobile-sheet block md:hidden">
    <Sheet :open="props.open" @update:open="emit('update:open')">
      <SheetContent side="bottom" data-list-scroll-container class="!z-9999 mb-12 h-[62vh] w-full overflow-y-auto overflow-x-hidden bg-background p-0">
        <SheetHeader class="sticky top-0 z-10 border-b bg-background p-4">
          <SheetTitle class="sr-only">Listados de Noruega</SheetTitle>
          <SheetDescription class="sr-only">Lista de empleos, alquileres o resultados de búsqueda.</SheetDescription>
          <div class="flex items-center justify-between gap-2">
            <div class="flex gap-2">
              <template v-if="isSearchActive">
                <div class="flex items-center rounded-full bg-slate-700 px-3 py-1.5 text-sm font-semibold text-white">
                  <Search class="mr-1 h-4 w-4" /> Resultados
                </div>
                <span class="self-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{{ searchResults.length }}</span>
              </template>
              <template v-else>
                <template v-if="showCategorySwitch">
                  <Button
                    type="button"
                    size="sm"
                    class="rounded-full"
                    :class="mapStore.selectedCategory === 'employment' ? 'bg-blue-600 text-white hover:bg-blue-600' : 'bg-gray-100 text-primary hover:bg-gray-200'"
                    @click="mapStore.setCategory('employment', true)">
                    <Briefcase class="mr-1 h-4 w-4" /> Empleo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    class="rounded-full"
                    :class="mapStore.selectedCategory === 'rental' ? 'bg-emerald-600 text-white hover:bg-emerald-600' : 'bg-gray-100 text-primary hover:bg-gray-200'"
                    @click="mapStore.setCategory('rental', true)">
                    <Home class="mr-1 h-4 w-4" /> Alquileres
                  </Button>
                </template>
                <div
                  v-else-if="singleVisibleCategory"
                  class="flex items-center rounded-full px-3 py-1.5 text-sm font-semibold text-white"
                  :class="singleVisibleCategory === 'employment' ? 'bg-blue-600' : 'bg-emerald-600'">
                  <Briefcase v-if="singleVisibleCategory === 'employment'" class="mr-1 h-4 w-4" />
                  <Home v-else class="mr-1 h-4 w-4" />
                  {{ singleVisibleCategory === 'employment' ? 'Empleo' : 'Alquileres' }}
                </div>
                <div v-else class="rounded-full bg-gray-100 px-3 py-1.5 text-sm font-semibold text-gray-500">
                  Sin categorías activas
                </div>
              </template>
            </div>
            <button type="button" title="Cerrar panel" class="cursor-pointer p-1" @click="emit('update:open')">
              <XIcon class="h-5 w-5" />
            </button>
          </div>
        </SheetHeader>

        <SearchResultsList
          v-if="isSearchActive"
          :results="searchResults"
          :query="activeQuery"
          :has-visible-scope="hasVisibleSearchScope"
          @select="openDetail" />
        <div v-else-if="!hasVisibleCategories" class="p-4 text-sm text-primary">
          Activa empleos o alquileres para ver resultados.
        </div>
        <ListingList
          v-else
          :listings="activeListings"
          :category="mapStore.selectedCategory"
          @select="openDetail" />
      </SheetContent>
    </Sheet>
  </div>
</template>
