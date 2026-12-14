<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { ChevronDownIcon, ChevronUpIcon, MapPin } from 'lucide-vue-next';
import type { ListingCategory, NorskListing } from '@/types/norsk';
import ListingCard from './ListingCard.vue';
import ListingFilters from './ListingFilters.vue';
import { useListingListState } from '../composables/useListingListState';
import { groupListingsByPlace } from '@/utils/listings';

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

const groupedListings = computed(() => groupListingsByPlace(props.listings, props.category));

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
  ? 'No hay empleos que coincidan con los filtros seleccionados.'
  : 'No hay alquileres que coincidan con el precio máximo seleccionado.');

const isCollapsed = (place: string, index: number): boolean => {
  return listState.getCollapsed(props.category, place) ?? index >= 3;
};

const toggleCollapse = (place: string, index: number) => {
  listState.setCollapsed(props.category, place, !isCollapsed(place, index));
};

const getVisibleCount = (place: string): number => {
  return listState.getVisibleCount(props.category, place, initialVisibleCount);
};

const showMore = (place: string) => {
  listState.setVisibleCount(props.category, place, getVisibleCount(place) + visibleCountStep);
};

</script>

<template>
  <div ref="root">
    <ListingFilters :category="category" />

    <div v-if="props.listings.length === 0" class="p-4 text-sm text-primary">
      {{ emptyLabel }}
    </div>

    <div v-else>
      <div v-for="(group, groupIndex) in groupedListings" :key="group.place">
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between border-b bg-white px-4 py-3 text-left text-primary"
        @click="toggleCollapse(group.place, groupIndex)">
        <span class="flex items-center gap-2">
          <MapPin class="h-4 w-4 text-gray-500" />
          <span class="text-sm font-medium text-gray-600">{{ group.place.toUpperCase() }} ({{ group.listings.length }})</span>
        </span>
        <ChevronDownIcon v-if="isCollapsed(group.place, groupIndex)" class="h-4 w-4 text-gray-500" />
        <ChevronUpIcon v-else class="h-4 w-4 text-gray-500" />
      </button>

      <div v-if="!isCollapsed(group.place, groupIndex)">
        <ListingCard
          v-for="listing in group.listings.slice(0, getVisibleCount(group.place))"
          :key="listing.id"
          :listing="listing"
          @select="selectListing" />

        <button
          v-if="group.listings.length > getVisibleCount(group.place)"
          type="button"
          class="w-full cursor-pointer border-b bg-white px-4 py-3 text-center text-sm font-semibold text-accent transition-colors hover:bg-secondary"
          @click="showMore(group.place)">
          Mostrar más en {{ group.place }} ({{ group.listings.length - getVisibleCount(group.place) }} restantes)
        </button>
      </div>
    </div>
    </div>
  </div>
</template>
