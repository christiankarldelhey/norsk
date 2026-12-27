<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { Banknote, Briefcase, ChevronDown, X } from 'lucide-vue-next';
import type { ListingCategory } from '@/types/norsk';
import ListingGlobalFilters from './ListingGlobalFilters.vue';
import { useListings } from '../composables/useListings';
import { useListingListState } from '../composables/useListingListState';

const props = defineProps<{
  category: ListingCategory;
}>();

const {
  selectedJobCategories,
  maxMonthlyRent,
  selectedListingZones,
  selectedListingSources,
  maxPublicationAgeDays,
  showFavoritesOnly,
  applicationStatusFilter,
  availableJobCategories,
  toggleJobCategory,
  clearJobCategories,
  setMaxMonthlyRent,
  clearListingFilters,
} = useListings();

const listState = useListingListState();
const rentInput = shallowRef<string | number>(maxMonthlyRent.value ?? '');
let rentDebounce: ReturnType<typeof setTimeout> | undefined;

const handleFiltersToggle = (event: Event) => {
  listState.setFiltersOpen(props.category, (event.target as HTMLDetailsElement).open);
};

watch(maxMonthlyRent, (value) => {
  rentInput.value = value ?? '';
});

watch(rentInput, (value) => {
  if (rentDebounce) clearTimeout(rentDebounce);
  rentDebounce = setTimeout(() => {
    if (value === '' || value === null || value === undefined) {
      setMaxMonthlyRent(null);
      return;
    }
    const parsed = Number(value);
    setMaxMonthlyRent(Number.isFinite(parsed) ? parsed : null);
  }, 350);
});

onBeforeUnmount(() => {
  if (rentDebounce) clearTimeout(rentDebounce);
});

const hasActiveFilter = computed(() => {
  return props.category === 'employment' ? selectedJobCategories.value.length > 0 : maxMonthlyRent.value !== null;
});

const hasSharedFilter = computed(() => {
  return selectedListingZones.value.length > 0
    || selectedListingSources.value.length > 0
    || maxPublicationAgeDays.value !== null
    || showFavoritesOnly.value
    || applicationStatusFilter.value !== 'all';
});

const hasAnyFilter = computed(() => hasActiveFilter.value || hasSharedFilter.value);

const currentFilterLabel = computed(() => {
  return props.category === 'employment' ? 'tipo de trabajo' : 'precio máximo';
});

const clearCurrentFilter = () => {
  if (props.category === 'employment') clearJobCategories();
  else setMaxMonthlyRent(null);
};
</script>

<template>
  <div class="border-b bg-white p-3 text-primary">
    <ListingGlobalFilters :category="category" />

    <div v-if="category === 'employment'">
      <details class="group" :open="listState.isFiltersOpen(category)" @toggle="handleFiltersToggle">
        <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
          <span class="flex items-center gap-2">
            <Briefcase class="h-4 w-4 text-blue-600" />
            Tipo de trabajo
            <span v-if="selectedJobCategories.length" class="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700">
              {{ selectedJobCategories.length }}
            </span>
          </span>
          <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
        </summary>

        <div v-if="availableJobCategories.length" class="mt-2 max-h-64 overflow-y-auto rounded-xl border bg-gray-50 p-2">
          <p class="px-2 pb-1 text-xs text-gray-500">Puedes elegir varios; se muestran empleos que coincidan con al menos uno.</p>
          <label
            v-for="option in availableJobCategories"
            :key="option.id"
            class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white">
            <input
              type="checkbox"
              class="h-4 w-4 rounded border-gray-300 accent-blue-600"
              :checked="selectedJobCategories.includes(option.id)"
              @change="toggleJobCategory(option.id)" />
            <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
            <span class="text-xs text-gray-500">{{ option.count }}</span>
          </label>
        </div>
        <p v-else class="mt-2 rounded-xl bg-gray-50 p-2 text-xs leading-relaxed text-gray-500">
          Los tipos de trabajo estarán disponibles cuando termine la clasificación de las ofertas.
        </p>
      </details>
    </div>

    <div v-else>
      <details class="group" :open="listState.isFiltersOpen(category)" @toggle="handleFiltersToggle">
        <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
          <span class="flex items-center gap-2">
            <Banknote class="h-4 w-4 text-emerald-600" />
            Precio máximo mensual
            <span v-if="maxMonthlyRent !== null" class="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
              1
            </span>
          </span>
          <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
        </summary>

        <div class="mt-2 rounded-xl border bg-gray-50 p-2">
          <div class="flex items-center gap-2">
            <input
              id="max-monthly-rent"
              v-model="rentInput"
              type="number"
              min="0"
              step="500"
              inputmode="numeric"
              placeholder="19000"
              class="h-9 min-w-0 flex-1 rounded-md border border-neutral-200 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-600" />
            <span class="text-xs font-medium text-gray-500">NOK/mes</span>
          </div>
          <p class="mt-1 px-1 text-xs text-gray-500">Se ocultan los alquileres por encima de ese máximo.</p>
        </div>
      </details>
    </div>

    <div v-if="hasAnyFilter" class="mt-2 flex flex-wrap gap-2">
      <button
        v-if="hasActiveFilter"
        type="button"
        class="flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600 transition-colors hover:bg-gray-200"
        @click="clearCurrentFilter">
        <X class="h-3 w-3" /> Limpiar {{ currentFilterLabel }}
      </button>
      <button
        type="button"
        class="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100"
        @click="clearListingFilters">
        <X class="h-3 w-3" /> Limpiar todos los filtros
      </button>
    </div>
  </div>
</template>
