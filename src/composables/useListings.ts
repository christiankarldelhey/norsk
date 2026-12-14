import { computed, shallowRef } from 'vue';
import jobPostingsUrl from '@/data/job-postings.json?url';
import rentalListingsUrl from '@/data/rental-listings.json?url';
import listingTranslationsUrl from '@/data/listing-translations.json?url';
import type { JobPosting, ListingTranslations, NorskListing, RentalListing } from '@/types/norsk';
import {
  JOB_CATEGORY_LABELS,
  applyListingTranslations,
  getJobCategoryLabel,
  normalizeJobPostings,
  normalizeRentalListings,
} from '@/utils/listings';

const allJobPostings = shallowRef<JobPosting[]>([]);
const allRentalListings = shallowRef<RentalListing[]>([]);
const listingsLoading = shallowRef(true);
const listingsError = shallowRef<string | null>(null);
const selectedJobCategories = shallowRef<string[]>([]);
const maxMonthlyRent = shallowRef<number | null>(null);

const loadListings = async () => {
  try {
    const [jobsResponse, rentalsResponse, translationsResponse] = await Promise.all([
      fetch(jobPostingsUrl),
      fetch(rentalListingsUrl),
      fetch(listingTranslationsUrl),
    ]);
    if (!jobsResponse.ok || !rentalsResponse.ok) throw new Error('No se pudieron cargar los datos');
    const [jobsJson, rentalsJson, translationsJson] = await Promise.all([
      jobsResponse.json(),
      rentalsResponse.json(),
      translationsResponse.ok ? translationsResponse.json() : Promise.resolve({}),
    ]);
    const translations = translationsJson as ListingTranslations;
    allJobPostings.value = applyListingTranslations(normalizeJobPostings(jobsJson), translations);
    allRentalListings.value = applyListingTranslations(normalizeRentalListings(rentalsJson), translations);
  } catch (error) {
    listingsError.value = error instanceof Error ? error.message : 'Error cargando los datos';
  } finally {
    listingsLoading.value = false;
  }
};

void loadListings();

const jobPostings = computed<JobPosting[]>(() => {
  if (!selectedJobCategories.value.length) return allJobPostings.value;
  return allJobPostings.value.filter((job) => job.jobCategories?.some((category) => selectedJobCategories.value.includes(category)));
});

const rentalListings = computed<RentalListing[]>(() => {
  if (maxMonthlyRent.value === null) return allRentalListings.value;
  return allRentalListings.value.filter((rental) => (
    typeof rental.estimatedMonthlyNok === 'number' && rental.estimatedMonthlyNok <= maxMonthlyRent.value!
  ));
});

const listings = computed<NorskListing[]>(() => [...jobPostings.value, ...rentalListings.value]);

const availableJobCategories = computed(() => {
  const counts = new Map<string, number>();
  for (const job of allJobPostings.value) {
    for (const category of job.jobCategories || []) counts.set(category, (counts.get(category) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, count, label: getJobCategoryLabel(id) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));
});

const toggleJobCategory = (category: string) => {
  if (!JOB_CATEGORY_LABELS[category]) return;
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

const clearListingFilters = () => {
  selectedJobCategories.value = [];
  maxMonthlyRent.value = null;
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
    availableJobCategories,
    toggleJobCategory,
    clearJobCategories,
    setMaxMonthlyRent,
    clearListingFilters,
  };
}
