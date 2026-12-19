import { computed, shallowRef } from 'vue';
import jobPostingsUrl from '@/data/job-postings.json?url';
import rentalListingsUrl from '@/data/rental-listings.json?url';
import listingTranslationsUrl from '@/data/listing-translations.json?url';
import favoriteListingsArchiveUrl from '@/data/favorite-listings-archive.json?url';
import type { JobPosting, ListingSource, ListingTranslations, ListingZoneId, NorskListing, RentalListing } from '@/types/norsk';
import { useFavorites } from './useFavorites';
import {
  JOB_CATEGORY_LABELS,
  LISTING_SOURCE_OPTIONS,
  LISTING_ZONE_OPTIONS,
  applyListingTranslations,
  getJobCategoryLabel,
  matchesListingSourceSelection,
  matchesListingZoneSelection,
  matchesPublicationWindow,
  normalizeJobPostings,
  normalizeRentalListings,
} from '@/utils/listings';

const allJobPostings = shallowRef<JobPosting[]>([]);
const allRentalListings = shallowRef<RentalListing[]>([]);
const listingsLoading = shallowRef(true);
const listingsError = shallowRef<string | null>(null);
const selectedJobCategories = shallowRef<string[]>([]);
const maxMonthlyRent = shallowRef<number | null>(null);
const selectedListingZones = shallowRef<ListingZoneId[]>([]);
const selectedListingSources = shallowRef<ListingSource[]>([]);
const maxPublicationAgeDays = shallowRef<number | null>(null);
const showFavoritesOnly = shallowRef(false);
const { isFavorite } = useFavorites();

const mergeUnavailableFavorites = <T extends NorskListing>(activeListings: T[], archivedListings: T[]): T[] => {
  const activeIds = new Set(activeListings.map((listing) => listing.id));
  const unavailableListings = archivedListings
    .filter((listing) => !activeIds.has(listing.id))
    .map((listing) => ({ ...listing, unavailable: true }));
  return [...activeListings, ...unavailableListings];
};

const loadListings = async () => {
  try {
    const [jobsResponse, rentalsResponse, translationsResponse, favoriteArchiveResponse] = await Promise.all([
      fetch(jobPostingsUrl),
      fetch(rentalListingsUrl),
      fetch(listingTranslationsUrl),
      fetch(favoriteListingsArchiveUrl),
    ]);
    if (!jobsResponse.ok || !rentalsResponse.ok) throw new Error('No se pudieron cargar los datos');
    const [jobsJson, rentalsJson, translationsJson, favoriteArchiveJson] = await Promise.all([
      jobsResponse.json(),
      rentalsResponse.json(),
      translationsResponse.ok ? translationsResponse.json() : Promise.resolve({}),
      favoriteArchiveResponse.ok ? favoriteArchiveResponse.json() : Promise.resolve([]),
    ]);
    const translations = translationsJson as ListingTranslations;
    const activeJobs = applyListingTranslations(normalizeJobPostings(jobsJson), translations);
    const activeRentals = applyListingTranslations(normalizeRentalListings(rentalsJson), translations);
    const archivedJobs = applyListingTranslations(normalizeJobPostings(favoriteArchiveJson), translations);
    const archivedRentals = applyListingTranslations(normalizeRentalListings(favoriteArchiveJson), translations);
    allJobPostings.value = mergeUnavailableFavorites(activeJobs, archivedJobs);
    allRentalListings.value = mergeUnavailableFavorites(activeRentals, archivedRentals);
  } catch (error) {
    listingsError.value = error instanceof Error ? error.message : 'Error cargando los datos';
  } finally {
    listingsLoading.value = false;
  }
};

void loadListings();

const matchesSharedListingFilters = (listing: NorskListing): boolean => {
  if (listing.unavailable && !isFavorite(listing.id)) return false;
  if (showFavoritesOnly.value && !isFavorite(listing.id)) return false;
  if (!matchesListingZoneSelection(listing, selectedListingZones.value)) return false;
  if (!matchesListingSourceSelection(listing, selectedListingSources.value)) return false;
  return matchesPublicationWindow(listing.publishedAt, maxPublicationAgeDays.value);
};

const jobPostings = computed<JobPosting[]>(() => {
  return allJobPostings.value.filter((job) => {
    if (!matchesSharedListingFilters(job)) return false;
    if (!selectedJobCategories.value.length) return true;
    return Boolean(job.jobCategories?.some((category) => selectedJobCategories.value.includes(category)));
  });
});

const rentalListings = computed<RentalListing[]>(() => {
  return allRentalListings.value.filter((rental) => {
    if (!matchesSharedListingFilters(rental)) return false;
    if (maxMonthlyRent.value === null) return true;
    return typeof rental.estimatedMonthlyNok === 'number' && rental.estimatedMonthlyNok <= maxMonthlyRent.value!;
  });
});

const listings = computed<NorskListing[]>(() => [...jobPostings.value, ...rentalListings.value]);

const availableJobCategories = computed(() => {
  const counts = new Map<string, number>();
  for (const job of allJobPostings.value) {
    if (!matchesSharedListingFilters(job)) continue;
    for (const category of job.jobCategories || []) counts.set(category, (counts.get(category) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, count, label: getJobCategoryLabel(id) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));
});

const uniqueValidValues = <T extends string>(values: string[], isValid: (value: string) => boolean): T[] => {
  return [...new Set(values.filter(isValid))] as T[];
};

const isJobCategory = (category: string): boolean => Boolean(JOB_CATEGORY_LABELS[category]);
const isListingZone = (zone: string): zone is ListingZoneId => LISTING_ZONE_OPTIONS.some((option) => option.id === zone);
const isListingSource = (source: string): source is ListingSource => LISTING_SOURCE_OPTIONS.some((option) => option.id === source);

const setJobCategories = (categories: string[]) => {
  selectedJobCategories.value = uniqueValidValues(categories, isJobCategory);
};

const toggleJobCategory = (category: string) => {
  if (!isJobCategory(category)) return;
  selectedJobCategories.value = selectedJobCategories.value.includes(category)
    ? selectedJobCategories.value.filter((entry) => entry !== category)
    : [...selectedJobCategories.value, category];
};

const clearJobCategories = () => {
  selectedJobCategories.value = [];
};

const setMaxMonthlyRent = (value: number | null) => {
  maxMonthlyRent.value = typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
};

const setListingZones = (zones: string[]) => {
  selectedListingZones.value = uniqueValidValues<ListingZoneId>(zones, isListingZone);
};

const toggleListingZone = (zone: ListingZoneId) => {
  if (!isListingZone(zone)) return;
  selectedListingZones.value = selectedListingZones.value.includes(zone)
    ? selectedListingZones.value.filter((entry) => entry !== zone)
    : [...selectedListingZones.value, zone];
};

const clearListingZones = () => {
  selectedListingZones.value = [];
};

const isListingSourceSelected = (source: ListingSource): boolean => {
  return !selectedListingSources.value.length || selectedListingSources.value.includes(source);
};

const setListingSources = (sources: string[]) => {
  selectedListingSources.value = uniqueValidValues<ListingSource>(sources, isListingSource);
};

const toggleListingSource = (source: ListingSource) => {
  if (!isListingSource(source)) return;
  const activeSources = selectedListingSources.value.length
    ? selectedListingSources.value
    : LISTING_SOURCE_OPTIONS.map((option) => option.id);

  if (!activeSources.includes(source)) {
    const nextSources = [...activeSources, source];
    selectedListingSources.value = nextSources.length === LISTING_SOURCE_OPTIONS.length ? [] : nextSources;
    return;
  }

  if (activeSources.length === 1) return;
  selectedListingSources.value = activeSources.filter((entry) => entry !== source);
};

const clearListingSources = () => {
  selectedListingSources.value = [];
};

const setMaxPublicationAgeDays = (value: number | null) => {
  maxPublicationAgeDays.value = value === null ? null : Math.max(0, Math.round(value));
};

const clearPublicationWindow = () => {
  maxPublicationAgeDays.value = null;
};

const setShowFavoritesOnly = (value: boolean) => {
  showFavoritesOnly.value = Boolean(value);
};

const clearListingFilters = () => {
  selectedJobCategories.value = [];
  maxMonthlyRent.value = null;
  selectedListingZones.value = [];
  selectedListingSources.value = [];
  maxPublicationAgeDays.value = null;
  showFavoritesOnly.value = false;
};

export function useListings() {
  return {
    jobPostings,
    rentalListings,
    allJobPostings,
    allRentalListings,
    listings,
    listingsLoading,
    listingsError,
    selectedJobCategories,
    maxMonthlyRent,
    selectedListingZones,
    selectedListingSources,
    maxPublicationAgeDays,
    showFavoritesOnly,
    availableJobCategories,
    setJobCategories,
    toggleJobCategory,
    clearJobCategories,
    setMaxMonthlyRent,
    setListingZones,
    toggleListingZone,
    clearListingZones,
    isListingSourceSelected,
    setListingSources,
    toggleListingSource,
    clearListingSources,
    setMaxPublicationAgeDays,
    clearPublicationWindow,
    setShowFavoritesOnly,
    clearListingFilters,
  };
}
