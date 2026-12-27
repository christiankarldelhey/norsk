<script setup lang="ts">
import { computed, useId } from 'vue';
import { CalendarDays, Check, ChevronDown, Heart, ListChecks, MapPin, Newspaper } from 'lucide-vue-next';
import type { ListingApplicationStatusFilter, ListingCategory, ListingSource, NorskListing } from '@/types/norsk';
import { APPLICATION_STATUS_FILTER_OPTIONS, matchesApplicationStatusFilter } from '@/utils/applicationStatus';
import {
  DEFAULT_ACTIVE_LISTING_SOURCES,
  OPT_IN_LISTING_SOURCES,
  LISTING_SOURCE_OPTIONS,
  LISTING_ZONE_OPTIONS,
  PUBLICATION_WINDOW_OPTIONS,
  formatDate,
  getListingZoneId,
  getPublicationAgeDays,
  matchesListingSourceSelection,
  matchesListingZoneSelection,
  matchesPublicationWindow,
} from '@/utils/listings';
import { useApplicationStatuses } from '../composables/useApplicationStatuses';
import { useFavorites } from '../composables/useFavorites';
import { useListings } from '../composables/useListings';

const props = defineProps<{
  category: ListingCategory;
}>();

const publicationWindowGroupName = `publication-window-${useId()}`;
const applicationStatusGroupName = `application-status-${useId()}`;

const {
  allJobPostings,
  allRentalListings,
  selectedJobCategories,
  maxMonthlyRent,
  selectedListingZones,
  selectedListingSources,
  maxPublicationAgeDays,
  showFavoritesOnly,
  applicationStatusFilter,
  toggleListingZone,
  clearListingZones,
  isListingSourceSelected,
  toggleListingSource,
  clearListingSources,
  setMaxPublicationAgeDays,
  clearPublicationWindow,
  setShowFavoritesOnly,
  setApplicationStatusFilter,
} = useListings();

const { isFavorite } = useFavorites();
const { getApplicationStatus } = useApplicationStatuses();

const categoryListings = computed<NorskListing[]>(() => {
  return props.category === 'employment' ? allJobPostings.value : allRentalListings.value;
});

const matchesCategorySpecificFilter = (listing: NorskListing): boolean => {
  if (listing.unavailable && !isFavorite(listing.id)) return false;
  if (listing.category === 'employment') {
    return !selectedJobCategories.value.length
      || Boolean(listing.jobCategories?.some((category) => selectedJobCategories.value.includes(category)));
  }
  return maxMonthlyRent.value === null
    || (typeof listing.estimatedMonthlyNok === 'number' && listing.estimatedMonthlyNok <= maxMonthlyRent.value);
};

const matchesFavoriteSelection = (listing: NorskListing): boolean => {
  return !showFavoritesOnly.value || isFavorite(listing.id);
};

const matchesApplicationStatusSelection = (listing: NorskListing): boolean => {
  return matchesApplicationStatusFilter(getApplicationStatus(listing.id), applicationStatusFilter.value);
};

const matchesBaseCountFilters = (listing: NorskListing): boolean => {
  return matchesListingSourceSelection(listing, selectedListingSources.value)
    && matchesPublicationWindow(listing.publishedAt, maxPublicationAgeDays.value)
    && matchesCategorySpecificFilter(listing);
};

const matchesSharedCountFilters = (listing: NorskListing): boolean => {
  return matchesBaseCountFilters(listing) && matchesApplicationStatusSelection(listing);
};

const matchesZoneCountScope = (listing: NorskListing): boolean => {
  return matchesSharedCountFilters(listing) && matchesFavoriteSelection(listing);
};

const matchesSourceCountScope = (listing: NorskListing): boolean => {
  return matchesListingZoneSelection(listing, selectedListingZones.value)
    && (OPT_IN_LISTING_SOURCES.has(listing.source) || matchesPublicationWindow(listing.publishedAt, maxPublicationAgeDays.value))
    && matchesCategorySpecificFilter(listing)
    && matchesFavoriteSelection(listing)
    && matchesApplicationStatusSelection(listing);
};

const matchesFavoriteCountScope = (listing: NorskListing): boolean => {
  return matchesListingZoneSelection(listing, selectedListingZones.value)
    && matchesSharedCountFilters(listing);
};

const matchesApplicationStatusCountScope = (listing: NorskListing): boolean => {
  return matchesListingZoneSelection(listing, selectedListingZones.value)
    && matchesBaseCountFilters(listing)
    && matchesFavoriteSelection(listing);
};

const zoneOptions = computed(() => {
  const counts = new Map(LISTING_ZONE_OPTIONS.map((option) => [option.id, 0]));
  for (const listing of categoryListings.value) {
    if (!matchesZoneCountScope(listing)) continue;
    const zone = getListingZoneId(listing);
    counts.set(zone, (counts.get(zone) || 0) + 1);
  }
  return LISTING_ZONE_OPTIONS.map((option) => ({
    ...option,
    count: counts.get(option.id) || 0,
  }));
});

const sourceOptions = computed(() => {
  return LISTING_SOURCE_OPTIONS.map((option) => ({
    ...option,
    count: categoryListings.value.filter((listing) => listing.source === option.id && matchesSourceCountScope(listing)).length,
  }));
});

const favoriteListingsCount = computed(() => {
  return categoryListings.value.filter((listing) => isFavorite(listing.id) && matchesFavoriteCountScope(listing)).length;
});

const applicationStatusOptions = computed(() => {
  const counts: Record<ListingApplicationStatusFilter, number> = {
    all: 0,
    active: 0,
    rejected: 0,
  };

  for (const listing of categoryListings.value) {
    if (!matchesApplicationStatusCountScope(listing)) continue;
    counts.all += 1;
    const status = getApplicationStatus(listing.id);
    if (status === 'applied' || status === 'in_progress') counts.active += 1;
    if (status === 'rejected') counts.rejected += 1;
  }

  return APPLICATION_STATUS_FILTER_OPTIONS.map((option) => ({
    ...option,
    count: counts[option.value],
  }));
});

const handleFavoritesOnlyChange = (event: Event) => {
  setShowFavoritesOnly((event.target as HTMLInputElement).checked);
};

const latestPublishedAt = computed(() => {
  return categoryListings.value.reduce((latest, listing) => {
    return (listing.publishedAt || '') > latest ? listing.publishedAt || '' : latest;
  }, '');
});

const latestPublicationAgeDays = computed(() => {
  return latestPublishedAt.value ? getPublicationAgeDays(latestPublishedAt.value) : null;
});

const latestPublicationAgeLabel = computed(() => {
  const age = latestPublicationAgeDays.value;
  if (age === null) return 'sin datos';
  if (age <= 0) return 'hoy';
  if (age === 1) return 'ayer';
  return `hace ${age} días`;
});

const latestPublicationClass = computed(() => {
  const age = latestPublicationAgeDays.value;
  if (age === null) return 'bg-gray-100 text-gray-500 ring-gray-200';
  if (age <= 1) return 'bg-emerald-50 text-emerald-700 ring-emerald-100';
  if (age <= 3) return 'bg-amber-50 text-amber-700 ring-amber-100';
  return 'bg-rose-50 text-rose-700 ring-rose-100';
});

const publicationButtonClass = (days: number | null): string => {
  const active = maxPublicationAgeDays.value === days;
  return active
    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
    : 'border-gray-200 bg-white text-gray-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900';
};

const applicationStatusRowClass = (value: ListingApplicationStatusFilter): string => {
  return applicationStatusFilter.value === value
    ? 'border-slate-300 bg-white shadow-sm'
    : 'border-transparent hover:bg-white';
};

const applicationStatusCheckClass = (value: ListingApplicationStatusFilter): string => {
  return applicationStatusFilter.value === value
    ? 'border-slate-700 bg-slate-700 text-white'
    : 'border-gray-300 bg-white text-transparent';
};

const activeSourceCount = computed(() => {
  return selectedListingSources.value.length || DEFAULT_ACTIVE_LISTING_SOURCES.length;
});

const isOnlyActiveSource = (source: ListingSource): boolean => {
  return isListingSourceSelected(source) && activeSourceCount.value === 1;
};
</script>

<template>
  <div class="mb-3 space-y-3 border-b border-gray-100 pb-3">
    <details class="group">
      <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span class="flex items-center gap-2">
          <ListChecks class="h-4 w-4 text-gray-500" />
          Estado de aplicación
          <span v-if="applicationStatusFilter !== 'all'" class="rounded-full bg-slate-700 px-2 py-0.5 text-xs font-bold text-white">
            1
          </span>
        </span>
        <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
      </summary>

      <div class="mt-2 rounded-xl border bg-gray-50 p-2">
        <p class="px-2 pb-2 text-xs text-gray-500">Por defecto se muestran todos; elige una vista de seguimiento.</p>
        <div class="space-y-1" role="radiogroup" aria-label="Filtrar por estado de aplicación">
          <label
            v-for="option in applicationStatusOptions"
            :key="option.value"
            class="flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-2 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-slate-400"
            :class="applicationStatusRowClass(option.value)">
            <input
              type="radio"
              class="sr-only"
              :name="applicationStatusGroupName"
              :checked="applicationStatusFilter === option.value"
              @change="setApplicationStatusFilter(option.value)" />
            <span
              class="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
              :class="applicationStatusCheckClass(option.value)"
              aria-hidden="true">
              <Check class="h-3 w-3" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-semibold text-slate-800">{{ option.label }}</span>
              <span class="block text-xs text-gray-500">{{ option.description }}</span>
            </span>
            <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold text-gray-500">{{ option.count }}</span>
          </label>
        </div>
      </div>
    </details>

    <details class="group">
      <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span class="flex items-center gap-2">
          <Heart
            class="h-4 w-4"
            :class="[
              category === 'employment' ? 'text-blue-600' : 'text-emerald-600',
              { 'fill-current': showFavoritesOnly },
            ]" />
          Solo favoritos
          <span
            class="rounded-full px-2 py-0.5 text-xs font-bold"
            :class="showFavoritesOnly
              ? (category === 'employment' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700')
              : 'bg-gray-100 text-gray-500'">
            {{ favoriteListingsCount }}
          </span>
        </span>
        <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
      </summary>

      <div class="mt-2 rounded-xl border bg-gray-50 p-2">
        <label class="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-gray-50">
          <input
            type="checkbox"
            class="h-4 w-4 rounded border-gray-300"
            :class="category === 'employment' ? 'accent-blue-600' : 'accent-emerald-600'"
            :checked="showFavoritesOnly"
            @change="handleFavoritesOnlyChange" />
          <span class="min-w-0 flex-1">Mostrar solo favoritos</span>
        </label>
        <p class="px-2 pt-1 text-[11px] leading-relaxed text-gray-500">
          Los favoritos también quedan marcados con un corazón en las listas.
        </p>
      </div>
    </details>

    <details class="group">
      <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span class="flex items-center gap-2">
          <CalendarDays class="h-4 w-4 text-gray-500" />
          Fecha de publicación
          <span v-if="maxPublicationAgeDays !== null" class="rounded-full bg-slate-700 px-2 py-0.5 text-xs font-bold text-white">
            1
          </span>
        </span>
        <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
      </summary>

      <div class="mt-2 rounded-xl border bg-gray-50 p-2">
        <div class="flex items-center justify-between px-1 pb-2">
          <p class="text-xs text-gray-500">Elige una ventana de publicación.</p>
          <button
            v-if="maxPublicationAgeDays !== null"
            type="button"
            class="cursor-pointer text-xs font-semibold text-gray-500 transition-colors hover:text-slate-900"
            @click="clearPublicationWindow">
            Limpiar
          </button>
        </div>

        <div
          class="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="radiogroup"
          aria-label="Filtrar por fecha de publicación">
          <label
            v-for="option in PUBLICATION_WINDOW_OPTIONS"
            :key="option.label"
            :title="option.activeLabel"
            class="shrink-0 cursor-pointer snap-start rounded-full border px-3 py-1.5 text-xs font-semibold transition-all has-focus-visible:ring-2 has-focus-visible:ring-slate-400"
            :class="publicationButtonClass(option.days)">
            <input
              type="radio"
              class="sr-only"
              :name="publicationWindowGroupName"
              :checked="maxPublicationAgeDays === option.days"
              @change="setMaxPublicationAgeDays(option.days)" />
            {{ option.label }}
          </label>
        </div>

        <p class="mt-2 px-1">
          <span class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1" :class="latestPublicationClass">
            Última publicación: {{ latestPublicationAgeLabel }}<template v-if="latestPublishedAt"> · {{ formatDate(latestPublishedAt) }}</template>
          </span>
        </p>
      </div>
    </details>

    <details class="group">
      <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span class="flex items-center gap-2">
          <MapPin class="h-4 w-4 text-gray-500" />
          Zona
          <span v-if="selectedListingZones.length" class="rounded-full bg-slate-700 px-2 py-0.5 text-xs font-bold text-white">
            {{ selectedListingZones.length }}
          </span>
        </span>
        <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
      </summary>

      <div class="mt-2 rounded-xl border bg-gray-50 p-2">
        <div class="flex items-center justify-between px-2 pb-1">
          <p class="text-xs text-gray-500">Puedes elegir varias zonas.</p>
          <button
            v-if="selectedListingZones.length"
            type="button"
            class="cursor-pointer text-xs font-semibold text-gray-500 transition-colors hover:text-slate-900"
            @click="clearListingZones">
            Limpiar
          </button>
        </div>
        <label
          v-for="option in zoneOptions"
          :key="option.id"
          class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white">
          <input
            type="checkbox"
            class="h-4 w-4 rounded border-gray-300 accent-slate-700"
            :checked="selectedListingZones.includes(option.id)"
            @change="toggleListingZone(option.id)" />
          <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
          <span class="text-xs text-gray-500">{{ option.count }}</span>
        </label>
        <p class="px-2 pt-1 text-[11px] leading-relaxed text-gray-500">
          Zonas aproximadas alrededor de centros urbanos; Lofoten se reconoce por sus municipios.
        </p>
      </div>
    </details>

    <details class="group">
      <summary class="flex cursor-pointer list-none items-center justify-between rounded-xl px-1 py-1 text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span class="flex items-center gap-2">
          <Newspaper class="h-4 w-4 text-gray-500" />
          Fuente
          <span v-if="selectedListingSources.length" class="rounded-full bg-slate-700 px-2 py-0.5 text-xs font-bold text-white">
            {{ selectedListingSources.length }}
          </span>
        </span>
        <ChevronDown class="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
      </summary>

      <div class="mt-2 rounded-xl border bg-gray-50 p-2">
        <div class="flex items-center justify-between px-2 pb-1">
          <p class="text-xs text-gray-500">Puedes elegir una o varias fuentes.</p>
          <button
            v-if="selectedListingSources.length"
            type="button"
            class="cursor-pointer text-xs font-semibold text-gray-500 transition-colors hover:text-slate-900"
            @click="clearListingSources">
            Limpiar
          </button>
        </div>
        <label
          v-for="option in sourceOptions"
          :key="option.id"
          class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white"
          :class="{ 'cursor-not-allowed opacity-50': isOnlyActiveSource(option.id) }">
          <input
            type="checkbox"
            class="h-4 w-4 rounded border-gray-300 accent-slate-700"
            :checked="isListingSourceSelected(option.id)"
            :disabled="isOnlyActiveSource(option.id)"
            @change="toggleListingSource(option.id)" />
          <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
          <span class="text-xs text-gray-500">{{ option.count }}</span>
        </label>
        <p v-if="category === 'rental'" class="px-2 pt-1 text-[11px] leading-relaxed text-gray-500">
          Los alquileres actuales provienen de FINN.no.
        </p>
      </div>
    </details>
  </div>
</template>
