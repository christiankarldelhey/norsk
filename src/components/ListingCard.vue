<script setup lang="ts">
import { computed } from 'vue';
import { Briefcase, Heart, Home, MapPin } from 'lucide-vue-next';
import ApplicationStatusBadge from './ApplicationStatusBadge.vue';
import type { NorskListing } from '@/types/norsk';
import { useApplicationStatuses } from '../composables/useApplicationStatuses';
import { useFavorites } from '../composables/useFavorites';
import {
  formatDate,
  getEmploymentSummary,
  getListingPlace,
  getRentalPriceLabel,
  getRentalSummary,
} from '@/utils/listings';

const props = withDefaults(defineProps<{
  listing: NorskListing;
  showPlace?: boolean;
}>(), {
  showPlace: false,
});

const emit = defineEmits<{
  select: [listing: NorskListing];
}>();

const { isFavorite } = useFavorites();
const { getApplicationStatus } = useApplicationStatuses();
const applicationStatus = computed(() => getApplicationStatus(props.listing.id));

const getPrimaryMeta = (listing: NorskListing): string => {
  return listing.category === 'employment' ? getEmploymentSummary(listing) : getRentalPriceLabel(listing);
};

const getSecondaryMeta = (listing: NorskListing): string => {
  return listing.category === 'employment' ? (listing.salaryText || '') : getRentalSummary(listing);
};

const getListingImage = (listing: NorskListing): string | undefined => {
  if (listing.imageUrl) return listing.imageUrl;
  if (listing.category === 'rental') return listing.images?.[0];
  return undefined;
};
</script>

<template>
  <button
    type="button"
    data-listing-card
    class="flex w-full cursor-pointer gap-3 border-b p-4 text-left text-primary transition-colors hover:bg-secondary"
    :class="{ 'opacity-75': props.listing.unavailable }"
    @click="emit('select', props.listing)">
    <div class="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl">
      <img
        v-if="getListingImage(props.listing)"
        :src="getListingImage(props.listing)"
        :alt="props.listing.title"
        loading="lazy"
        class="h-full w-full object-cover"
        :class="{ grayscale: props.listing.unavailable }" />
      <div
        v-else
        class="flex h-full w-full items-center justify-center"
        :class="props.listing.category === 'employment'
          ? 'bg-gradient-to-br from-blue-50 via-blue-100 to-slate-100 text-blue-700'
          : 'bg-gradient-to-br from-emerald-50 via-emerald-100 to-lime-50 text-emerald-700'">
        <Briefcase v-if="props.listing.category === 'employment'" class="h-7 w-7" />
        <Home v-else class="h-7 w-7" />
      </div>
      <span
        v-if="props.listing.unavailable"
        class="absolute left-1.5 top-1.5 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
        No disponible
      </span>
      <ApplicationStatusBadge
        :status="applicationStatus"
        class="absolute bottom-1.5 left-1.5" />
      <span
        v-if="isFavorite(props.listing.id)"
        title="Guardado en favoritos"
        class="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/95 shadow-sm ring-1 ring-black/5"
        :class="props.listing.category === 'employment' ? 'text-blue-600' : 'text-emerald-600'">
        <Heart class="h-3.5 w-3.5 fill-current" />
      </span>
    </div>

    <div class="min-w-0 flex-1">
      <p v-if="props.showPlace" class="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
        <MapPin class="h-3 w-3 shrink-0" />
        <span class="min-w-0 truncate">{{ getListingPlace(props.listing) }}</span>
        <span v-if="props.listing.publishedAt" title="Fecha de publicación" class="shrink-0 text-gray-400">· {{ formatDate(props.listing.publishedAt) }}</span>
      </p>
      <h4 class="line-clamp-2 pb-1 text-sm font-semibold leading-snug">{{ props.listing.title }}</h4>
      <p class="line-clamp-1 text-xs font-medium" :class="props.listing.category === 'employment' ? 'text-blue-700' : 'text-emerald-700'">
        {{ getPrimaryMeta(props.listing) }}
      </p>
      <p v-if="getSecondaryMeta(props.listing)" class="mt-1 line-clamp-1 text-xs text-gray-500">
        {{ getSecondaryMeta(props.listing) }}
      </p>
      <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-gray-600">{{ props.listing.description }}</p>
    </div>
  </button>
</template>
