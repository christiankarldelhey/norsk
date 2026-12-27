import { readonly, shallowRef, watch } from 'vue';
import type { ActiveListingApplicationStatus, ListingApplicationStatus } from '@/types/norsk';

const APPLICATION_STATUSES_STORAGE_KEY = 'norsk:listing-application-statuses';
const APPLICATION_STATUSES_REMOTE_MIGRATION_KEY = 'norsk:listing-application-statuses-remote-migrated';

type ApplicationStatusStore = Record<string, ActiveListingApplicationStatus>;

type RemoteApplicationStatusRow = {
  listing_id?: unknown;
  status?: unknown;
};

const ACTIVE_APPLICATION_STATUSES = new Set<ActiveListingApplicationStatus>(['applied', 'in_progress', 'rejected']);

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabasePublishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const remoteApplicationStatusesEnabled = Boolean(supabaseUrl && supabasePublishableKey);
const applicationStatusesEndpoint = remoteApplicationStatusesEnabled ? `${supabaseUrl}/rest/v1/listing_application_statuses` : '';

const isActiveApplicationStatus = (status: unknown): status is ActiveListingApplicationStatus => {
  return typeof status === 'string' && ACTIVE_APPLICATION_STATUSES.has(status as ActiveListingApplicationStatus);
};

const readApplicationStatuses = (): ApplicationStatusStore => {
  if (typeof window === 'undefined') return {};

  try {
    const rawValue = window.localStorage.getItem(APPLICATION_STATUSES_STORAGE_KEY);
    if (!rawValue) return {};
    const parsed = JSON.parse(rawValue) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>)
        .filter(([, status]) => isActiveApplicationStatus(status))
    ) as ApplicationStatusStore;
  } catch {
    return {};
  }
};

const applicationStatuses = shallowRef<ApplicationStatusStore>(readApplicationStatuses());

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== APPLICATION_STATUSES_STORAGE_KEY) return;
    applicationStatuses.value = readApplicationStatuses();
  });
}

watch(applicationStatuses, (value) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPLICATION_STATUSES_STORAGE_KEY, JSON.stringify(value));
  } catch {
  }
});

let applicationStatusesMutationVersion = 0;
let remoteSyncInFlight = false;

const remoteRequest = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const response = await fetch(`${applicationStatusesEndpoint}${path}`, {
    ...init,
    headers: {
      apikey: supabasePublishableKey,
      ...(supabasePublishableKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${supabasePublishableKey}` }),
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  if (!response.ok) throw new Error(`Supabase application statuses error ${response.status}`);
  return response;
};

const fetchRemoteApplicationStatuses = async (): Promise<ApplicationStatusStore> => {
  const response = await remoteRequest('?select=listing_id,status');
  const rows = await response.json() as RemoteApplicationStatusRow[];
  return Object.fromEntries(
    rows
      .filter((row): row is { listing_id: string; status: ActiveListingApplicationStatus } => {
        return typeof row.listing_id === 'string' && row.listing_id.length > 0 && isActiveApplicationStatus(row.status);
      })
      .map((row) => [row.listing_id, row.status] as const)
  );
};

const upsertRemoteApplicationStatus = async (listingId: string, status: ActiveListingApplicationStatus): Promise<void> => {
  await remoteRequest('', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{
      listing_id: listingId,
      status,
      updated_at: new Date().toISOString(),
    }]),
  });
};

const deleteRemoteApplicationStatus = async (listingId: string): Promise<void> => {
  await remoteRequest(`?listing_id=eq.${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
};

const syncRemoteApplicationStatuses = async (): Promise<void> => {
  if (!remoteApplicationStatusesEnabled || typeof window === 'undefined' || remoteSyncInFlight) return;

  remoteSyncInFlight = true;
  try {
    const syncMutationVersion = applicationStatusesMutationVersion;
    let remoteStatuses = await fetchRemoteApplicationStatuses();
    const shouldMergeExistingLocalStatuses = window.localStorage.getItem(APPLICATION_STATUSES_REMOTE_MIGRATION_KEY) !== 'true';

    if (shouldMergeExistingLocalStatuses) {
      const localStatuses = applicationStatuses.value;
      await Promise.all(
        Object.entries(localStatuses).map(([listingId, status]) => upsertRemoteApplicationStatus(listingId, status))
      );
      remoteStatuses = { ...remoteStatuses, ...localStatuses };
      window.localStorage.setItem(APPLICATION_STATUSES_REMOTE_MIGRATION_KEY, 'true');
    }

    if (syncMutationVersion === applicationStatusesMutationVersion) applicationStatuses.value = remoteStatuses;
  } catch (error) {
    console.warn('[application-statuses] no se pudieron sincronizar los estados remotos', error);
  } finally {
    remoteSyncInFlight = false;
  }
};

void syncRemoteApplicationStatuses();
if (typeof window !== 'undefined' && remoteApplicationStatusesEnabled) {
  window.setInterval(() => {
    void syncRemoteApplicationStatuses();
  }, 60000);
}

const getApplicationStatus = (listingId: string): ListingApplicationStatus => {
  return applicationStatuses.value[listingId] || 'none';
};

const syncApplicationStatusMutation = async (
  listingId: string,
  status: ListingApplicationStatus,
  previousStatuses: ApplicationStatusStore
): Promise<void> => {
  if (!remoteApplicationStatusesEnabled) return;

  try {
    if (isActiveApplicationStatus(status)) await upsertRemoteApplicationStatus(listingId, status);
    else await deleteRemoteApplicationStatus(listingId);
    applicationStatusesMutationVersion += 1;
  } catch (error) {
    applicationStatusesMutationVersion += 1;
    applicationStatuses.value = previousStatuses;
    console.warn('[application-statuses] no se pudo guardar el cambio remoto', error);
  }
};

const setApplicationStatus = (listingId: string, status: ListingApplicationStatus): void => {
  if (!['none', 'applied', 'in_progress', 'rejected'].includes(status)) return;
  if (getApplicationStatus(listingId) === status) return;

  applicationStatusesMutationVersion += 1;
  const previousStatuses = applicationStatuses.value;
  const nextStatuses = { ...applicationStatuses.value };
  if (isActiveApplicationStatus(status)) nextStatuses[listingId] = status;
  else delete nextStatuses[listingId];
  applicationStatuses.value = nextStatuses;
  void syncApplicationStatusMutation(listingId, status, previousStatuses);
};

export function useApplicationStatuses() {
  return {
    applicationStatuses: readonly(applicationStatuses),
    remoteApplicationStatusesEnabled,
    getApplicationStatus,
    setApplicationStatus,
  };
}
