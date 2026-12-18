<script setup lang="ts">
import { computed } from 'vue';
import { Briefcase, Home, Search } from 'lucide-vue-next';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import ListingDetail from './ListingDetail.vue';
import ListingList from './ListingList.vue';
import SearchResultsList from './SearchResultsList.vue';
import { useListingSearch } from '../composables/useListingSearch';
import { useMapStore } from '../store/mapStore';
import type { JobPosting, ListingCategory, NorskListing, RentalListing } from '@/types/norsk';

const props = defineProps<{
  jobPostings: JobPosting[];
  rentalListings: RentalListing[];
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

const categoryControlClass = (category: ListingCategory) => {
  if (!mapStore.visibleCategories[category]) return 'text-primary/40 opacity-60';
  return category === 'employment'
    ? '!bg-blue-600 !text-white hover:!bg-blue-700'
    : '!bg-emerald-600 !text-white hover:!bg-emerald-700';
};

const categoryControlTitle = (category: ListingCategory) => {
  const label = category === 'employment' ? 'empleos' : 'alquileres';
  return mapStore.visibleCategories[category] ? `Ocultar ${label} del mapa` : `Mostrar ${label} en el mapa`;
};

const tabClass = (category: ListingCategory) => {
  const active = mapStore.selectedCategory === category;
  if (!active) return 'bg-gray-100 text-primary hover:bg-gray-200';
  return category === 'employment'
    ? 'bg-blue-600 text-white hover:bg-blue-600'
    : 'bg-emerald-600 text-white hover:bg-emerald-600';
};

const openDetail = (listing: NorskListing) => {
  mapStore.selectListing(listing, true);
};
</script>

<template>
  <div class="hidden md:block">
    <Sidebar collapsible="none">
      <SidebarContent class="flex h-screen flex-row gap-0 bg-background text-white">
        <SidebarGroup class="w-[50px] min-w-[50px] border-r bg-background">
          <SidebarGroupContent class="flex flex-col items-center pt-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton as-child>
                  <Button
                    type="button"
                    :title="categoryControlTitle('employment')"
                    :aria-pressed="mapStore.visibleCategories.employment"
                    class="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-background p-2 text-primary transition-colors hover:bg-secondary"
                    :class="categoryControlClass('employment')"
                    @click="mapStore.toggleCategoryVisibility('employment')">
                    <Briefcase class="h-5 w-5" />
                  </Button>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton as-child>
                  <Button
                    type="button"
                    :title="categoryControlTitle('rental')"
                    :aria-pressed="mapStore.visibleCategories.rental"
                    class="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-background p-2 text-primary transition-colors hover:bg-secondary"
                    :class="categoryControlClass('rental')"
                    @click="mapStore.toggleCategoryVisibility('rental')">
                    <Home class="h-5 w-5" />
                  </Button>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <div class="flex h-screen flex-1 flex-col overflow-hidden bg-background">
          <div class="flex shrink-0 cursor-default flex-row items-center justify-start gap-3 border-b bg-background p-4 text-primary shadow-sm">
            <div class="flex min-w-0 flex-row items-center gap-2">
              <template v-if="isSearchActive">
                <div class="flex items-center rounded-full bg-slate-700 px-3 py-1.5 text-sm font-semibold text-white">
                  <Search class="mr-1 h-4 w-4" /> Resultados
                </div>
                <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{{ searchResults.length }}</span>
              </template>
              <template v-else>
                <template v-if="showCategorySwitch">
                  <Button
                    type="button"
                    size="sm"
                    class="rounded-full"
                    :class="tabClass('employment')"
                    @click="mapStore.setCategory('employment', true)">
                    <Briefcase class="mr-1 h-4 w-4" /> Empleo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    class="rounded-full"
                    :class="tabClass('rental')"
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
                <span v-if="hasVisibleCategories" class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{{ activeListings.length }}</span>
              </template>
            </div>
          </div>

          <ListingDetail
            v-if="mapStore.detailOpen && mapStore.selectedListing"
            :listing="mapStore.selectedListing"
            @back="mapStore.closeDetail()" />
          <div v-else data-list-scroll-container class="min-h-0 flex-1 overflow-y-auto">
            <SearchResultsList
              v-if="isSearchActive"
              :results="searchResults"
              :query="activeQuery"
              :has-visible-scope="hasVisibleSearchScope"
              @select="openDetail" />
            <div v-else-if="!hasVisibleCategories" class="p-4 text-sm text-primary">
              Activa empleos o alquileres desde los controles de la izquierda para ver resultados.
            </div>
            <ListingList
              v-else
              :listings="activeListings"
              :category="mapStore.selectedCategory"
              @select="openDetail" />
          </div>
        </div>
      </SidebarContent>
    </Sidebar>
  </div>
</template>
