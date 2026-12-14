import { reactive } from 'vue';
import type { ListingCategory } from '@/types/norsk';

type ListingListCategoryState = {
  visibleCount: number | null;
  scrollTop: number;
  filtersOpen: boolean;
};

const createCategoryState = (): ListingListCategoryState => ({
  visibleCount: null,
  scrollTop: 0,
  filtersOpen: false,
});

const listState = reactive<Record<ListingCategory, ListingListCategoryState>>({
  employment: createCategoryState(),
  rental: createCategoryState(),
});

export function useListingListState() {
  const getVisibleCount = (category: ListingCategory, fallback: number): number => {
    return listState[category].visibleCount ?? fallback;
  };

  const setVisibleCount = (category: ListingCategory, count: number): void => {
    listState[category].visibleCount = count;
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
    getVisibleCount,
    setVisibleCount,
    getScrollTop,
    setScrollTop,
    isFiltersOpen,
    setFiltersOpen,
  };
}
