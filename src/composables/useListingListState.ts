import { reactive } from 'vue';
import type { ListingCategory } from '@/types/norsk';

type ListingListCategoryState = {
  collapsedPlaces: Record<string, boolean>;
  visibleCounts: Record<string, number>;
  scrollTop: number;
  filtersOpen: boolean;
};

const createCategoryState = (): ListingListCategoryState => ({
  collapsedPlaces: {},
  visibleCounts: {},
  scrollTop: 0,
  filtersOpen: false,
});

const listState = reactive<Record<ListingCategory, ListingListCategoryState>>({
  employment: createCategoryState(),
  rental: createCategoryState(),
});

export function useListingListState() {
  const getCollapsed = (category: ListingCategory, place: string): boolean | undefined => {
    return listState[category].collapsedPlaces[place];
  };

  const setCollapsed = (category: ListingCategory, place: string, collapsed: boolean): void => {
    listState[category].collapsedPlaces[place] = collapsed;
  };

  const getVisibleCount = (category: ListingCategory, place: string, fallback: number): number => {
    return listState[category].visibleCounts[place] ?? fallback;
  };

  const setVisibleCount = (category: ListingCategory, place: string, count: number): void => {
    listState[category].visibleCounts[place] = count;
  };

  const getScrollTop = (category: ListingCategory): number => {
    return listState[category].scrollTop;
  };

  const setScrollTop = (category: ListingCategory, scrollTop: number): void => {
    listState[category].scrollTop = Math.max(0, scrollTop);
  };

  const isFiltersOpen = (category: ListingCategory): boolean => {
    return listState[category].filtersOpen;
  };

  const setFiltersOpen = (category: ListingCategory, open: boolean): void => {
    listState[category].filtersOpen = open;
  };

  return {
    getCollapsed,
    setCollapsed,
    getVisibleCount,
    setVisibleCount,
    getScrollTop,
    setScrollTop,
    isFiltersOpen,
    setFiltersOpen,
  };
}
