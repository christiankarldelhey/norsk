<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { ListingCategory, NorskListing } from '@/types/norsk';
import ListingCard from './ListingCard.vue';
import ListingFilters from './ListingFilters.vue';
import { useListingListState } from '../composables/useListingListState';

const props = defineProps<{
  listings: NorskListing[];
  category: ListingCategory;
}>();

const emit = defineEmits<{
  select: [listing: NorskListing];
}>();

const listState = useListingListState();
const initialVisibleCount = 25;
const visibleCountStep = 50;
const rootRef = useTemplateRef<HTMLElement>('root');
let scrollContainer: HTMLElement | null = null;
let restoreScrollFrame: number | undefined;

const sortedListings = computed(() => {
  return [...props.listings].sort((a, b) => {
    if (props.category === 'employment') {
      return (b.publishedAt || '').localeCompare(a.publishedAt || '') || a.title.localeCompare(b.title, 'es');
    }

    const aPrice = a.category === 'rental' ? a.estimatedMonthlyNok ?? Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY;
    const bPrice = b.category === 'rental' ? b.estimatedMonthlyNok ?? Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY;
    return aPrice - bPrice || a.title.localeCompare(b.title, 'es');
  });
});

const visibleCount = computed(() => listState.getVisibleCount(props.category, initialVisibleCount));
const visibleListings = computed(() => sortedListings.value.slice(0, visibleCount.value));
const hiddenCount = computed(() => Math.max(0, sortedListings.value.length - visibleCount.value));

const findScrollContainer = (): HTMLElement | null => {
  const element = rootRef.value?.closest('[data-list-scroll-container]');
  return element instanceof HTMLElement ? element : null;
};

const saveScrollPosition = () => {
  if (!scrollContainer) return;
  listState.setScrollTop(props.category, scrollContainer.scrollTop);
};

const restoreScrollPosition = () => {
  if (restoreScrollFrame !== undefined) cancelAnimationFrame(restoreScrollFrame);
  restoreScrollFrame = requestAnimationFrame(() => {
    const container = scrollContainer ?? findScrollContainer();
    if (!container) return;
    container.scrollTop = listState.getScrollTop(props.category);
  });
};

onMounted(() => {
  scrollContainer = findScrollContainer();
  scrollContainer?.addEventListener('scroll', saveScrollPosition, { passive: true });
  void nextTick(restoreScrollPosition);
});

onBeforeUnmount(() => {
  saveScrollPosition();
  scrollContainer?.removeEventListener('scroll', saveScrollPosition);
  if (restoreScrollFrame !== undefined) cancelAnimationFrame(restoreScrollFrame);
});

const selectListing = (listing: NorskListing) => {
  saveScrollPosition();
  emit('select', listing);
};

watch(() => props.category, async () => {
  await nextTick();
  restoreScrollPosition();
});

watch(() => props.listings.length, async (length) => {
  if (!length) return;
  await nextTick();
  restoreScrollPosition();
});

const emptyLabel = computed(() => props.category === 'employment'
  ? 'No hay empleos en la zona visible del mapa que coincidan con los filtros seleccionados.'
  : 'No hay alquileres en la zona visible del mapa que coincidan con el precio máximo seleccionado.');

const showMore = () => {
  listState.setVisibleCount(props.category, visibleCount.value + visibleCountStep);
};
</script>

<template>
  <div ref="root">
    <ListingFilters :category="category" />

    <div v-if="props.listings.length === 0" class="p-4 text-sm text-primary">
      {{ emptyLabel }}
    </div>

    <div v-else>
      <ListingCard
        v-for="listing in visibleListings"
        :key="listing.id"
        :listing="listing"
        show-place
        @select="selectListing" />

      <button
        v-if="hiddenCount > 0"
        type="button"
        class="w-full cursor-pointer border-b bg-white px-4 py-3 text-center text-sm font-semibold text-accent transition-colors hover:bg-secondary"
        @click="showMore">
        Mostrar más resultados en esta zona ({{ hiddenCount }} restantes)
      </button>
    </div>
  </div>
</template>
