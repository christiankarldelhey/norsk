import { nextTick, shallowRef, watch } from 'vue';
import type { ListingApplicationStatusFilter, ListingCategory, ListingSource, ListingZoneId } from '@/types/norsk';
import {
  JOB_CATEGORY_LABELS,
  LISTING_SOURCE_OPTIONS,
  LISTING_ZONE_OPTIONS,
} from '@/utils/listings';
import { useListings } from './useListings';
import { useListingSearch } from './useListingSearch';
import { useMapStore } from '../store/mapStore';

const LISTING_CATEGORIES: ListingCategory[] = ['employment', 'rental'];
const JOB_CATEGORY_IDS = Object.keys(JOB_CATEGORY_LABELS);
const LISTING_ZONE_IDS = LISTING_ZONE_OPTIONS.map((option) => option.id);
const LISTING_SOURCE_IDS = LISTING_SOURCE_OPTIONS.map((option) => option.id);
const MANAGED_URL_KEYS = [
  'q',
  'view',
  'categories',
  'favorites',
  'application',
  'published',
  'zones',
  'sources',
  'jobs',
  'rent',
  'listing',
];

let initialized = false;
let applyingUrlState = false;
let navigatingBackFromDetail = false;
const pendingListingId = shallowRef<string | null>(null);

const splitUrlList = (value: string | null): string[] => {
  return value?.split(',').map((entry) => entry.trim()).filter(Boolean) ?? [];
};

const orderedUrlValues = <T extends string>(value: string | null, allowedValues: T[]): T[] => {
  const selected = new Set(splitUrlList(value));
  return allowedValues.filter((entry) => selected.has(entry));
};

const parseIntegerParam = (value: string | null, allowZero = false): number | null => {
  if (value === null) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  if (allowZero ? parsed < 0 : parsed <= 0) return null;
  return Math.round(parsed);
};

const parseBooleanParam = (value: string | null): boolean => {
  return value === '1' || value === 'true' || value === 'yes';
};

const isListingCategory = (value: string | null): value is ListingCategory => {
  return Boolean(value && LISTING_CATEGORIES.includes(value as ListingCategory));
};

const isApplicationStatusFilter = (value: string | null): value is ListingApplicationStatusFilter => {
  return value === 'all' || value === 'active' || value === 'rejected';
};

const parseVisibleCategories = (value: string | null): Record<ListingCategory, boolean> => {
  if (value === 'none') return { employment: false, rental: false };
  const categories = orderedUrlValues(value, LISTING_CATEGORIES);
  if (value !== null && categories.length) {
    return {
      employment: categories.includes('employment'),
      rental: categories.includes('rental'),
    };
  }
  return { employment: true, rental: true };
};

export function useShareableUrlState() {
  if (initialized) return;
  initialized = true;

  const mapStore = useMapStore();
  const {
    allJobPostings,
    allRentalListings,
    listingsLoading,
    selectedJobCategories,
    maxMonthlyRent,
    selectedListingZones,
    selectedListingSources,
    maxPublicationAgeDays,
    showFavoritesOnly,
    applicationStatusFilter,
    setJobCategories,
    setMaxMonthlyRent,
    setListingZones,
    setListingSources,
    setMaxPublicationAgeDays,
    setShowFavoritesOnly,
    setApplicationStatusFilter,
  } = useListings();
  const { query } = useListingSearch();

  const activeDetailListingId = (): string => {
    return mapStore.detailOpen || mapStore.mobileDetailOpen ? mapStore.selectedListing?.id ?? '' : '';
  };

  const orderedSelectedValues = <T extends string>(selectedValues: T[], allowedValues: T[]): T[] => {
    const selected = new Set(selectedValues);
    return allowedValues.filter((entry) => selected.has(entry));
  };

  const buildUrlParams = (): URLSearchParams => {
    const params = new URLSearchParams(window.location.search);
    for (const key of MANAGED_URL_KEYS) params.delete(key);

    const searchQuery = query.value.trim();
    if (searchQuery) params.set('q', searchQuery);
    if (mapStore.selectedCategory !== 'employment') params.set('view', mapStore.selectedCategory);

    const employmentVisible = mapStore.visibleCategories.employment;
    const rentalVisible = mapStore.visibleCategories.rental;
    if (!employmentVisible || !rentalVisible) {
      const visibleValue = !employmentVisible && !rentalVisible
        ? 'none'
        : employmentVisible ? 'employment' : 'rental';
      params.set('categories', visibleValue);
    }

    if (showFavoritesOnly.value) params.set('favorites', '1');
    if (applicationStatusFilter.value !== 'all') params.set('application', applicationStatusFilter.value);
    if (maxPublicationAgeDays.value !== null) params.set('published', String(maxPublicationAgeDays.value));

    const zones = orderedSelectedValues<ListingZoneId>(selectedListingZones.value, LISTING_ZONE_IDS);
    if (zones.length) params.set('zones', zones.join(','));
    const sources = orderedSelectedValues<ListingSource>(selectedListingSources.value, LISTING_SOURCE_IDS);
    if (sources.length) params.set('sources', sources.join(','));
    const jobs = orderedSelectedValues(selectedJobCategories.value, JOB_CATEGORY_IDS);
    if (jobs.length) params.set('jobs', jobs.join(','));
    if (maxMonthlyRent.value !== null) params.set('rent', String(maxMonthlyRent.value));

    const listingId = activeDetailListingId() || pendingListingId.value || '';
    if (listingId) params.set('listing', listingId);

    return params;
  };

  const writeUrlState = () => {
    if (applyingUrlState || navigatingBackFromDetail || typeof window === 'undefined') return;
    const serializedParams = buildUrlParams().toString().replace(/%2C/g, ',');
    const nextUrl = `${window.location.pathname}${serializedParams ? `?${serializedParams}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;

    const historyState = window.history.state && typeof window.history.state === 'object'
      ? window.history.state as Record<string, unknown>
      : {};
    const isPushedDetailEntry = historyState.norskListingDetail === true;
    const detailListingId = activeDetailListingId();

    if (!detailListingId && isPushedDetailEntry) {
      navigatingBackFromDetail = true;
      window.history.back();
      return;
    }

    const currentListingId = new URLSearchParams(window.location.search).get('listing');
    const shouldPushDetail = Boolean(detailListingId)
      && !isPushedDetailEntry
      && currentListingId !== detailListingId;
    if (shouldPushDetail) {
      window.history.pushState({ ...historyState, norskListingDetail: true }, '', nextUrl);
      return;
    }
    window.history.replaceState(window.history.state, '', nextUrl);
  };

  const applyUrlState = () => {
    if (typeof window === 'undefined') return;
    applyingUrlState = true;
    const params = new URLSearchParams(window.location.search);

    mapStore.setVisibleCategories(parseVisibleCategories(params.get('categories')));
    const view = params.get('view');
    mapStore.setSelectedCategory(isListingCategory(view) ? view : 'employment');

    query.value = params.get('q') ?? '';
    setShowFavoritesOnly(parseBooleanParam(params.get('favorites')));
    const applicationStatusParam = params.get('application');
    setApplicationStatusFilter(isApplicationStatusFilter(applicationStatusParam) ? applicationStatusParam : 'all');
    setMaxPublicationAgeDays(parseIntegerParam(params.get('published'), true));
    setListingZones(orderedUrlValues(params.get('zones'), LISTING_ZONE_IDS));
    setListingSources(orderedUrlValues(params.get('sources'), LISTING_SOURCE_IDS));
    setJobCategories(orderedUrlValues(params.get('jobs'), JOB_CATEGORY_IDS));
    setMaxMonthlyRent(parseIntegerParam(params.get('rent')));

    const listingId = params.get('listing')?.trim() || null;
    pendingListingId.value = listingId;
    if (!listingId) mapStore.closeDetail();

    void nextTick(() => {
      applyingUrlState = false;
      writeUrlState();
    });
  };

  const resolvePendingListing = () => {
    const listingId = pendingListingId.value;
    if (!listingId) return;

    const listing = [...allJobPostings.value, ...allRentalListings.value]
      .find((candidate) => candidate.id === listingId);
    if (!listing) {
      if (!listingsLoading.value) pendingListingId.value = null;
      return;
    }

    if (!mapStore.visibleCategories[listing.category]) {
      mapStore.setVisibleCategories({
        employment: mapStore.visibleCategories.employment || listing.category === 'employment',
        rental: mapStore.visibleCategories.rental || listing.category === 'rental',
      });
    }
    mapStore.setSelectedCategory(listing.category);

    const alreadyOpen = mapStore.selectedListing?.id === listing.id
      && (mapStore.detailOpen || mapStore.mobileDetailOpen);
    if (!alreadyOpen) {
      const mobileViewport = window.matchMedia('(max-width: 767px)').matches;
      if (mobileViewport) mapStore.openMobileListing(listing);
      else mapStore.selectListing(listing, true);
    }
    pendingListingId.value = null;
  };

  applyUrlState();

  watch(
    () => [
      query.value,
      selectedJobCategories.value,
      maxMonthlyRent.value,
      selectedListingZones.value,
      selectedListingSources.value,
      maxPublicationAgeDays.value,
      showFavoritesOnly.value,
      applicationStatusFilter.value,
      mapStore.selectedCategory,
      mapStore.visibleCategories.employment,
      mapStore.visibleCategories.rental,
      mapStore.selectedListing?.id,
      mapStore.detailOpen,
      mapStore.mobileDetailOpen,
      pendingListingId.value,
    ],
    writeUrlState,
    { flush: 'post' },
  );

  watch(
    [allJobPostings, allRentalListings, listingsLoading, pendingListingId],
    resolvePendingListing,
    { immediate: true, flush: 'post' },
  );

  window.addEventListener('popstate', () => {
    navigatingBackFromDetail = false;
    applyUrlState();
  });
}
