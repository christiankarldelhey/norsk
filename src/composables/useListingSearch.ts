import { computed, shallowRef, watch, type ComputedRef } from 'vue';
import MiniSearch, { type SearchResult } from 'minisearch';
import type { JobPosting, NorskListing, RentalListing } from '@/types/norsk';
import { APPLICATION_STATUS_LIST_PRIORITIES } from '@/utils/applicationStatus';
import { getJobCategoryLabel, matchesListingSourceSelection } from '@/utils/listings';
import { useApplicationStatuses } from './useApplicationStatuses';
import { useListings } from './useListings';
import { useFavorites } from './useFavorites';
import { useMapStore } from '../store/mapStore';

type SearchDocument = {
  id: string;
  listing: NorskListing;
};

const query = shallowRef('');
const activeQuery = shallowRef('');
const resultsScrollTop = shallowRef(0);
const resultsVisibleCount = shallowRef(50);
const searchIndex = shallowRef<MiniSearch<SearchDocument> | null>(null);
const searchIndexReady = shallowRef(false);
const searchIndexError = shallowRef<string | null>(null);

let initialized = false;
let debounceTimeout: ReturnType<typeof setTimeout> | undefined;
let searchResultsRef: ComputedRef<NorskListing[]> | undefined;
let hasVisibleSearchScopeRef: ComputedRef<boolean> | undefined;

export const normalizeSearchText = (value: string): string => {
  return value
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
};

const tokenizeSearchText = (text: string): string[] => {
  return normalizeSearchText(text).match(/[a-z0-9]+/g) ?? [];
};

const joinUniqueText = (values: Array<string | undefined>): string => {
  return [...new Set(values.filter((value): value is string => Boolean(value?.trim())))].join(' ');
};

const getEmploymentSearchText = (listing: NorskListing): string => {
  if (listing.category !== 'employment') return '';
  const job = listing as JobPosting;
  return joinUniqueText([job.employer, job.occupation, job.originalOccupation]);
};

const getCategorySearchText = (listing: NorskListing): string => {
  if (listing.category === 'employment') {
    const job = listing as JobPosting;
    return joinUniqueText((job.jobCategories ?? []).flatMap((category) => [
      category.replace(/_/g, ' '),
      getJobCategoryLabel(category),
    ]));
  }

  const rental = listing as RentalListing;
  return joinUniqueText([
    rental.rentalType === 'temporary' ? 'temporal' : 'largo plazo',
    rental.furnished === undefined ? undefined : rental.furnished ? 'amueblado' : 'sin amueblar',
  ]);
};

const extractSearchField = (document: SearchDocument, fieldName: string): string => {
  const listing = document.listing;
  switch (fieldName) {
    case 'id':
      return document.id;
    case 'title':
      return joinUniqueText([listing.title, listing.originalTitle]);
    case 'employment':
      return getEmploymentSearchText(listing);
    case 'location':
      return joinUniqueText([listing.location.city, listing.location.municipality, listing.location.region]);
    case 'categories':
      return getCategorySearchText(listing);
    case 'description':
      return joinUniqueText([listing.description, listing.originalDescription]);
    default:
      return '';
  }
};

const createSearchIndex = (): MiniSearch<SearchDocument> => {
  return new MiniSearch<SearchDocument>({
    fields: ['title', 'employment', 'location', 'categories', 'description'],
    idField: 'id',
    extractField: extractSearchField,
    tokenize: tokenizeSearchText,
    searchOptions: {
      combineWith: 'AND',
      prefix: (term) => term.length >= 4,
      fuzzy: (term) => term.length >= 4 ? 1 : 0,
      maxFuzzy: 1,
      boost: {
        title: 8,
        employment: 6,
        location: 5,
        categories: 4,
        description: 1,
      },
      weights: {
        prefix: 0.65,
        fuzzy: 0.4,
      },
    },
  });
};

const titleCollator = new Intl.Collator('es', { sensitivity: 'base' });

const sortSearchResults = (results: SearchResult[], listingById: Map<string, NorskListing>): NorskListing[] => {
  return results
    .map((result) => ({ result, listing: listingById.get(String(result.id)) }))
    .filter((entry): entry is { result: SearchResult; listing: NorskListing } => Boolean(entry.listing))
    .sort((a, b) => {
      return b.result.score - a.result.score
        || (b.listing.publishedAt || '').localeCompare(a.listing.publishedAt || '')
        || titleCollator.compare(a.listing.title, b.listing.title);
    })
    .map((entry) => entry.listing);
};

const initializeListingSearch = () => {
  if (initialized) return;
  initialized = true;

  const mapStore = useMapStore();
  const { allJobPostings, allRentalListings, selectedListingSources } = useListings();
  const { isFavorite } = useFavorites();
  const { getApplicationStatus } = useApplicationStatuses();

  const searchDocuments = computed<SearchDocument[]>(() => {
    return [...allJobPostings.value, ...allRentalListings.value].map((listing) => ({
      id: listing.id,
      listing,
    }));
  });

  const listingById = computed(() => {
    return new Map(searchDocuments.value.map((document) => [document.id, document.listing]));
  });

  let indexBuild = 0;
  watch(searchDocuments, async (documents) => {
    const build = ++indexBuild;
    searchIndex.value = null;
    searchIndexReady.value = false;
    searchIndexError.value = null;
    if (!documents.length) return;

    try {
      const index = createSearchIndex();
      await index.addAllAsync(documents, { chunkSize: 150 });
      if (build !== indexBuild) return;
      searchIndex.value = index;
      searchIndexReady.value = true;
    } catch (error) {
      if (build !== indexBuild) return;
      searchIndexError.value = error instanceof Error ? error.message : 'No se pudo preparar la búsqueda';
    }
  }, { immediate: true, flush: 'post' });

  const hasVisibleSearchScope = computed(() => {
    return mapStore.visibleCategories.employment || mapStore.visibleCategories.rental;
  });
  hasVisibleSearchScopeRef = hasVisibleSearchScope;

  searchResultsRef = computed<NorskListing[]>(() => {
    if (!activeQuery.value || !searchIndex.value || !hasVisibleSearchScope.value) return [];

    const results = searchIndex.value.search(activeQuery.value);
    const scopedResults = results.filter((result) => {
      const listing = listingById.value.get(String(result.id));
      return Boolean(listing
        && mapStore.visibleCategories[listing.category]
        && (!listing.unavailable || isFavorite(listing.id))
        && matchesListingSourceSelection(listing, selectedListingSources.value));
    });
    return sortSearchResults(scopedResults, listingById.value).sort((a, b) => {
      return APPLICATION_STATUS_LIST_PRIORITIES[getApplicationStatus(a.id)]
        - APPLICATION_STATUS_LIST_PRIORITIES[getApplicationStatus(b.id)];
    });
  });

  watch(query, (value) => {
    if (debounceTimeout) clearTimeout(debounceTimeout);
    const nextQuery = value.trim();
    if (nextQuery.length < 2) {
      activeQuery.value = '';
      return;
    }
    debounceTimeout = setTimeout(() => {
      activeQuery.value = nextQuery;
    }, 300);
  });

  watch(activeQuery, () => {
    resultsScrollTop.value = 0;
    resultsVisibleCount.value = 50;
  });
};

export function useListingSearch() {
  initializeListingSearch();

  const clearSearch = () => {
    if (debounceTimeout) clearTimeout(debounceTimeout);
    query.value = '';
    activeQuery.value = '';
  };

  const showMoreResults = () => {
    resultsVisibleCount.value += 50;
  };

  return {
    query,
    activeQuery,
    searchResults: searchResultsRef as ComputedRef<NorskListing[]>,
    hasVisibleSearchScope: hasVisibleSearchScopeRef as ComputedRef<boolean>,
    isSearchActive: computed(() => activeQuery.value.length >= 2),
    searchIndexReady,
    searchIndexError,
    resultsScrollTop,
    resultsVisibleCount,
    clearSearch,
    showMoreResults,
  };
}
