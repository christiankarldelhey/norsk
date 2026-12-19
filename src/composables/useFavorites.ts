import { computed, readonly, shallowRef, watch } from 'vue';

const FAVORITES_STORAGE_KEY = 'norsk:favorites';
const FAVORITES_REMOTE_MIGRATION_KEY = 'norsk:favorites-remote-migrated';

type FavoriteEntry = {
  favorite: true;
};

type FavoriteStore = Record<string, FavoriteEntry>;

type RemoteFavoriteRow = {
  listing_id?: unknown;
};

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabasePublishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const remoteFavoritesEnabled = Boolean(supabaseUrl && supabasePublishableKey);
const favoritesEndpoint = remoteFavoritesEnabled ? `${supabaseUrl}/rest/v1/favorites` : '';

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

const toFavoriteStore = (ids: Iterable<string>): FavoriteStore => {
  return Object.fromEntries([...ids].map((id) => [id, { favorite: true as const }] as const));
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
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(value));
  } catch {
  }
});

const favoriteCount = computed(() => Object.keys(favorites.value).length);
let favoritesMutationVersion = 0;
let remoteSyncInFlight = false;

const remoteRequest = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const response = await fetch(`${favoritesEndpoint}${path}`, {
    ...init,
    headers: {
      apikey: supabasePublishableKey,
      ...(supabasePublishableKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${supabasePublishableKey}` }),
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  if (!response.ok) throw new Error(`Supabase favorites error ${response.status}`);
  return response;
};

const fetchRemoteFavoriteIds = async (): Promise<string[]> => {
  const response = await remoteRequest('?select=listing_id');
  const rows = await response.json() as RemoteFavoriteRow[];
  return rows.map((row) => row.listing_id).filter((id): id is string => typeof id === 'string' && id.length > 0);
};

const insertRemoteFavorites = async (ids: string[]): Promise<void> => {
  if (!ids.length) return;
  await remoteRequest('', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify(ids.map((listing_id) => ({ listing_id }))),
  });
};

const deleteRemoteFavorite = async (listingId: string): Promise<void> => {
  await remoteRequest(`?listing_id=eq.${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
};

const syncRemoteFavorites = async (): Promise<void> => {
  if (!remoteFavoritesEnabled || typeof window === 'undefined' || remoteSyncInFlight) return;

  remoteSyncInFlight = true;
  try {
    const syncMutationVersion = favoritesMutationVersion;
    let remoteIds = await fetchRemoteFavoriteIds();
    const shouldMergeExistingLocalFavorites = window.localStorage.getItem(FAVORITES_REMOTE_MIGRATION_KEY) !== 'true';

    if (shouldMergeExistingLocalFavorites) {
      const remoteIdSet = new Set(remoteIds);
      const missingLocalIds = Object.keys(favorites.value).filter((id) => !remoteIdSet.has(id));
      await insertRemoteFavorites(missingLocalIds);
      remoteIds = [...new Set([...remoteIds, ...missingLocalIds])];
      window.localStorage.setItem(FAVORITES_REMOTE_MIGRATION_KEY, 'true');
    }

    if (syncMutationVersion === favoritesMutationVersion) favorites.value = toFavoriteStore(remoteIds);
  } catch (error) {
    console.warn('[favorites] no se pudieron sincronizar los favoritos remotos', error);
  } finally {
    remoteSyncInFlight = false;
  }
};

void syncRemoteFavorites();
if (typeof window !== 'undefined' && remoteFavoritesEnabled) {
  window.setInterval(() => {
    void syncRemoteFavorites();
  }, 60000);
}

const isFavorite = (listingId: string): boolean => {
  return favorites.value[listingId]?.favorite === true;
};

const syncFavoriteMutation = async (listingId: string, favorite: boolean, previousFavorites: FavoriteStore): Promise<void> => {
  if (!remoteFavoritesEnabled) return;

  try {
    if (favorite) await insertRemoteFavorites([listingId]);
    else await deleteRemoteFavorite(listingId);
    favoritesMutationVersion += 1;
  } catch (error) {
    favoritesMutationVersion += 1;
    favorites.value = previousFavorites;
    console.warn('[favorites] no se pudo guardar el cambio remoto', error);
  }
};

const setFavorite = (listingId: string, favorite: boolean): void => {
  if (isFavorite(listingId) === favorite) return;
  favoritesMutationVersion += 1;
  const previousFavorites = favorites.value;
  const nextFavorites = { ...favorites.value };
  if (favorite) nextFavorites[listingId] = { favorite: true };
  else delete nextFavorites[listingId];
  favorites.value = nextFavorites;
  void syncFavoriteMutation(listingId, favorite, previousFavorites);
};

const toggleFavorite = (listingId: string): void => {
  setFavorite(listingId, !isFavorite(listingId));
};

export function useFavorites() {
  return {
    favorites: readonly(favorites),
    favoriteCount,
    remoteFavoritesEnabled,
    isFavorite,
    setFavorite,
    toggleFavorite,
  };
}
