import { computed, readonly, shallowRef, watch } from 'vue';

const FAVORITES_STORAGE_KEY = 'norsk:favorites';

type FavoriteEntry = {
  favorite: true;
};

type FavoriteStore = Record<string, FavoriteEntry>;

const readFavorites = (): FavoriteStore => {
  if (typeof window === 'undefined') return {};

  try {
    const rawValue = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!rawValue) return {};
    const parsed = JSON.parse(rawValue) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>)
        .filter(([, entry]) => {
          return Boolean(entry && typeof entry === 'object' && (entry as { favorite?: unknown }).favorite === true);
        })
        .map(([id]) => [id, { favorite: true as const }] as const)
    ) as FavoriteStore;
  } catch {
    return {};
  }
};

const favorites = shallowRef<FavoriteStore>(readFavorites());

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== FAVORITES_STORAGE_KEY) return;
    favorites.value = readFavorites();
  });
}

watch(favorites, (value) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(value));
});

const favoriteCount = computed(() => Object.keys(favorites.value).length);

const isFavorite = (listingId: string): boolean => {
  return favorites.value[listingId]?.favorite === true;
};

const setFavorite = (listingId: string, favorite: boolean): void => {
  const nextFavorites = { ...favorites.value };
  if (favorite) nextFavorites[listingId] = { favorite: true };
  else delete nextFavorites[listingId];
  favorites.value = nextFavorites;
};

const toggleFavorite = (listingId: string): void => {
  setFavorite(listingId, !isFavorite(listingId));
};

export function useFavorites() {
  return {
    favorites: readonly(favorites),
    favoriteCount,
    isFavorite,
    setFavorite,
    toggleFavorite,
  };
}
