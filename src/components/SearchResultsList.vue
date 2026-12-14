<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { Search } from 'lucide-vue-next';
import type { NorskListing } from '@/types/norsk';
import ListingCard from './ListingCard.vue';
import { useListingSearch } from '../composables/useListingSearch';

const props = defineProps<{
  results: NorskListing[];
  query: string;
  hasVisibleScope: boolean;
}>();

const emit = defineEmits<{
  select: [listing: NorskListing];
}>();

const {
  resultsScrollTop,
  resultsVisibleCount,
  searchIndexError,
  searchIndexReady,
  showMoreResults,
} = useListingSearch();

const rootRef = useTemplateRef<HTMLElement>('root');
let scrollContainer: HTMLElement | null = null;
let restoreScrollFrame: number | undefined;

const visibleResults = computed(() => props.results.slice(0, resultsVisibleCount.value));
const remainingCount = computed(() => Math.max(0, props.results.length - resultsVisibleCount.value));
const resultCountLabel = computed(() => props.results.length === 1 ? 'resultado' : 'resultados');

const findScrollContainer = (): HTMLElement | null => {
  const element = rootRef.value?.closest('[data-list-scroll-container]');
  return element instanceof HTMLElement ? element : null;
};

const saveScrollPosition = () => {
  if (!scrollContainer) return;
  resultsScrollTop.value = Math.max(0, scrollContainer.scrollTop);
};

const restoreScrollPosition = () => {
  if (restoreScrollFrame !== undefined) cancelAnimationFrame(restoreScrollFrame);
  restoreScrollFrame = requestAnimationFrame(() => {
    const container = scrollContainer ?? findScrollContainer();
    if (!container) return;
    container.scrollTop = resultsScrollTop.value;
  });
};

onMounted(() => {
  scrollContainer = findScrollContainer();
  scrollContainer?.addEventListener('scroll', saveScrollPosition, { passive: true });
  void nextTick(restoreScrollPosition);
});

onBeforeUnmount(() => {
  scrollContainer?.removeEventListener('scroll', saveScrollPosition);
  if (restoreScrollFrame !== undefined) cancelAnimationFrame(restoreScrollFrame);
});

const selectListing = (listing: NorskListing) => {
  saveScrollPosition();
  emit('select', listing);
};

watch(() => props.query, async () => {
  await nextTick();
  restoreScrollPosition();
});
</script>

<template>
  <div ref="root" class="text-primary">
    <div class="border-b bg-white px-4 py-3">
      <div class="flex items-center gap-2 text-sm font-semibold" data-search-summary>
        <Search class="h-4 w-4 text-accent" />
        <span>{{ props.results.length }} {{ resultCountLabel }} para “{{ props.query }}”</span>
      </div>
      <p class="mt-1 text-xs text-gray-500">Los filtros habituales están pausados mientras dure la búsqueda.</p>
    </div>

    <div v-if="!props.hasVisibleScope" class="p-4 text-sm leading-relaxed text-gray-600">
      Activá empleos o alquileres para buscar.
    </div>

    <div v-else-if="searchIndexError" class="p-4 text-sm text-red-600">
      No se pudo preparar la búsqueda. Recargá la página para intentarlo de nuevo.
    </div>

    <div v-else-if="!searchIndexReady" class="p-4 text-sm text-gray-600">
      Preparando el índice de búsqueda…
    </div>

    <div v-else-if="props.results.length === 0" class="p-4 text-sm text-gray-600">
      No hay resultados relevantes para “{{ props.query }}”.
    </div>

    <div v-else>
      <ListingCard
        v-for="listing in visibleResults"
        :key="listing.id"
        :listing="listing"
        show-place
        @select="selectListing" />

      <button
        v-if="remainingCount > 0"
        type="button"
        class="w-full cursor-pointer border-b bg-white px-4 py-3 text-center text-sm font-semibold text-accent transition-colors hover:bg-secondary"
        @click="showMoreResults">
        Mostrar más ({{ remainingCount }} restantes)
      </button>
    </div>
  </div>
</template>
