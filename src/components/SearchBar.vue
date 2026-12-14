<script setup lang="ts">
import { Input } from '@/components/ui/input';
import { Briefcase, Home, Search, X } from 'lucide-vue-next';
import { useMapStore } from '../store/mapStore';
import { useMobile } from '../composables/useMobile';
import { useListingSearch } from '../composables/useListingSearch';
import type { ListingCategory } from '@/types/norsk';

const { isMobile } = useMobile();
const mapStore = useMapStore();
const { query, clearSearch } = useListingSearch();

const categoryIndicatorClass = (category: ListingCategory): string => {
  if (!mapStore.visibleCategories[category]) return 'bg-gray-100 text-gray-400';
  return category === 'employment' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700';
};

const categoryIndicatorTitle = (category: ListingCategory): string => {
  const label = category === 'employment' ? 'empleos' : 'alquileres';
  return mapStore.visibleCategories[category] ? `Buscando en ${label}` : `No se busca en ${label}`;
};
</script>

<template>
  <div
    class="fixed top-5 z-9999 flex items-center"
    :class="isMobile ? 'right-2' : 'right-5'">
    <div
      class="relative rounded-xl bg-white shadow-lg ring-1 ring-black/5"
      :class="isMobile ? 'w-56' : 'w-80'">
      <Input
        v-model="query"
        autocomplete="off"
        id="search"
        type="text"
        :placeholder="$t('search_placeholder')"
        class="h-10 w-full border-0 pl-10 pr-24 shadow-none focus-visible:ring-0" />
      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
        <Search class="h-4 w-4 text-muted-foreground" />
      </span>

      <div class="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
        <span class="pointer-events-none flex items-center gap-1">
          <span
            :title="categoryIndicatorTitle('employment')"
            :aria-label="categoryIndicatorTitle('employment')"
            class="flex h-6 w-6 items-center justify-center rounded-full transition-colors"
            :class="categoryIndicatorClass('employment')">
            <Briefcase class="h-3.5 w-3.5" />
          </span>
          <span
            :title="categoryIndicatorTitle('rental')"
            :aria-label="categoryIndicatorTitle('rental')"
            class="flex h-6 w-6 items-center justify-center rounded-full transition-colors"
            :class="categoryIndicatorClass('rental')">
            <Home class="h-3.5 w-3.5" />
          </span>
        </span>
        <button
          v-if="query"
          type="button"
          title="Limpiar búsqueda"
          aria-label="Limpiar búsqueda"
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
          @click="clearSearch">
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
