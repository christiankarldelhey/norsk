import type { JobPosting, ListingSource, ListingTranslations, ListingZoneId, MapViewportBounds, NorskListing, RentalListing } from '@/types/norsk';

const validSources = new Set(['eures', 'finn', 'airbnb', 'marcos_perren', 'other']);

export const JOB_CATEGORY_LABELS: Record<string, string> = {
  limpieza: 'Limpieza',
  cocina_cafeteria: 'Cocina / cafetería',
  camarero_bar: 'Camarero / bar',
  hotel_alojamiento: 'Hotel / alojamiento',
  turismo_ocio: 'Turismo / ocio',
  comercio_ventas: 'Comercio / ventas',
  atencion_cliente: 'Atención al cliente',
  almacen_logistica: 'Almacén / logística',
  construccion: 'Construcción',
  industria_produccion: 'Industria / producción',
  transporte_conduccion: 'Transporte / conducción',
  salud_cuidados: 'Salud / cuidados',
  educacion_infancia: 'Educación / infancia',
  oficina_administracion: 'Oficina / administración',
  tecnologia: 'Tecnología',
  belleza_bienestar: 'Belleza / bienestar',
  seguridad: 'Seguridad',
  mecanica_mantenimiento: 'Mecánica / mantenimiento',
  agricultura_pesca: 'Agricultura / pesca',
  gestion_liderazgo: 'Gestión / liderazgo',
  medios_creativos: 'Medios / creativo',
  otro: 'Otro',
};

export const getJobCategoryLabel = (category: string): string => {
  return JOB_CATEGORY_LABELS[category] || category.replace(/_/g, ' ');
};

export const LISTING_ZONE_OPTIONS: Array<{ id: ListingZoneId; label: string }> = [
  { id: 'oslo_area', label: 'Oslo y alrededores' },
  { id: 'bergen_area', label: 'Bergen y alrededores' },
  { id: 'stavanger_area', label: 'Stavanger y alrededores' },
  { id: 'trondheim_area', label: 'Trondheim y alrededores' },
  { id: 'kristiansand_area', label: 'Kristiansand y alrededores' },
  { id: 'lofoten', label: 'Lofoten' },
  { id: 'tromso_area', label: 'Tromsø y alrededores' },
  { id: 'other', label: 'Resto de Noruega' },
];

export const LISTING_SOURCE_OPTIONS: Array<{ id: ListingSource; label: string }> = [
  { id: 'eures', label: 'EURES' },
  { id: 'finn', label: 'FINN.no' },
  { id: 'marcos_perren', label: 'Marcos Perren' },
];

// Opt-in sources are hidden unless explicitly selected in the source filter.
export const OPT_IN_LISTING_SOURCES = new Set<ListingSource>(['marcos_perren']);
export const DEFAULT_ACTIVE_LISTING_SOURCES: ListingSource[] = LISTING_SOURCE_OPTIONS
  .map((option) => option.id)
  .filter((id) => !OPT_IN_LISTING_SOURCES.has(id));

const lofotenMunicipalities = new Set(['vågan', 'vestvågøy', 'flakstad', 'moskenes', 'røst', 'værøy']);
const lofotenPlaces = new Set([
  'svolvær',
  'kabelvåg',
  'henningsvær',
  'leknes',
  'stamsund',
  'ballstad',
  'ramberg',
  'reine',
  'sørvågen',
  'å',
]);

const metroZoneDefinitions: Array<{ id: ListingZoneId; center: [number, number]; radiusKm: number }> = [
  { id: 'oslo_area', center: [59.9139, 10.7522], radiusKm: 60 },
  { id: 'bergen_area', center: [60.3929, 5.3221], radiusKm: 50 },
  { id: 'stavanger_area', center: [58.9699, 5.7331], radiusKm: 40 },
  { id: 'trondheim_area', center: [63.4305, 10.3951], radiusKm: 40 },
  { id: 'kristiansand_area', center: [58.1467, 7.9956], radiusKm: 32 },
  { id: 'tromso_area', center: [69.6492, 18.9553], radiusKm: 55 },
];

const normalizePlaceName = (value?: string): string => {
  return value?.trim().toLowerCase() || '';
};

const distanceKm = (from: [number, number], to: [number, number]): number => {
  const earthRadiusKm = 6371;
  const deltaLatitude = (to[0] - from[0]) * Math.PI / 180;
  const deltaLongitude = (to[1] - from[1]) * Math.PI / 180;
  const fromLatitude = from[0] * Math.PI / 180;
  const toLatitude = to[0] * Math.PI / 180;
  const haversine = Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(deltaLongitude / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
};

export const getListingZoneId = (listing: NorskListing): ListingZoneId => {
  const region = normalizePlaceName(listing.location.region);
  const municipality = normalizePlaceName(listing.location.municipality);
  const city = normalizePlaceName(listing.location.city);

  if (region === 'nordland' && (lofotenMunicipalities.has(municipality) || lofotenPlaces.has(city))) return 'lofoten';

  const position: [number, number] = [listing.location.latitude, listing.location.longitude];
  const metroZone = metroZoneDefinitions.find((zone) => distanceKm(zone.center, position) <= zone.radiusKm);
  return metroZone?.id || 'other';
};

export const matchesListingZoneSelection = (listing: NorskListing, selectedZones: ListingZoneId[]): boolean => {
  return !selectedZones.length || selectedZones.includes(getListingZoneId(listing));
};

export const matchesListingSourceSelection = (listing: NorskListing, selectedSources: ListingSource[]): boolean => {
  if (OPT_IN_LISTING_SOURCES.has(listing.source)) return selectedSources.includes(listing.source);
  return !selectedSources.length || selectedSources.includes(listing.source);
};

export const PUBLICATION_WINDOW_OPTIONS: Array<{ days: number | null; label: string; activeLabel: string }> = [
  { days: null, label: 'Todas', activeLabel: 'Todas las fechas' },
  { days: 0, label: 'Hoy', activeLabel: 'Publicadas hoy' },
  { days: 2, label: '3 días', activeLabel: 'Últimos 3 días' },
  { days: 6, label: '7 días', activeLabel: 'Últimos 7 días' },
  { days: 13, label: '14 días', activeLabel: 'Últimos 14 días' },
  { days: 29, label: '30 días', activeLabel: 'Últimos 30 días' },
];

const dayMs = 24 * 60 * 60 * 1000;

const parsePublicationDate = (value: string): Date | null => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const parsed = new Date(year, month - 1, day);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) return null;
    return parsed;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

export const getPublicationAgeDays = (publishedAt: string, now = new Date()): number | null => {
  const published = parsePublicationDate(publishedAt);
  if (!published) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - published.getTime()) / dayMs);
};

export const matchesPublicationWindow = (publishedAt: string | undefined, maxAgeDays: number | null, now = new Date()): boolean => {
  if (maxAgeDays === null) return true;
  if (!publishedAt) return false;
  const age = getPublicationAgeDays(publishedAt, now);
  return age !== null && age <= maxAgeDays;
};

const hashText = (value: string, seed = 0): string => {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0, ch; i < value.length; i++) {
    ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
};

export const hashListingContent = (title: string, description: string, occupation = ''): string => {
  return hashText(`${title || ''}\n---\n${occupation}\n---\n${description || ''}`);
};

export const applyListingTranslations = <T extends NorskListing>(listings: T[], translations: ListingTranslations): T[] => {
  return listings.map((listing) => {
    const translation = translations[listing.id];
    if (!translation) return listing;
    const occupation = listing.category === 'employment' ? listing.occupation || '' : '';
    if (translation.sourceHash !== hashListingContent(listing.title, listing.description, occupation)) return listing;

    const translated = {
      ...listing,
      originalTitle: listing.title,
      originalDescription: listing.description,
      originalLanguage: translation.language,
      title: translation.title,
      description: translation.description,
    } as T;

    if (translated.category === 'employment') {
      if (translation.occupation) {
        translated.originalOccupation = translated.occupation;
        translated.occupation = translation.occupation;
      }
      translated.jobCategories = translation.jobCategories?.length ? translation.jobCategories : ['otro'];
    }
    return translated;
  });
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null;
};

const hasValidLocation = (listing: NorskListing): boolean => {
  const location = listing.location;
  return Boolean(
    location &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number' &&
    location.country === 'Norway' &&
    (location.precision === 'exact' || location.precision === 'approximate')
  );
};

const hasBaseFields = (value: unknown): value is NorskListing => {
  if (!isRecord(value)) return false;
  const listing = value as unknown as NorskListing;
  return Boolean(
    typeof listing.id === 'string' &&
    typeof listing.title === 'string' &&
    typeof listing.description === 'string' &&
    typeof listing.sourceUrl === 'string' &&
    typeof listing.publishedAt === 'string' && listing.publishedAt.length > 0 &&
    validSources.has(listing.source) &&
    hasValidLocation(listing)
  );
};

export const normalizeJobPostings = (input: unknown): JobPosting[] => {
  if (!Array.isArray(input)) return [];
  return input.filter((item): item is JobPosting => {
    return hasBaseFields(item) && item.category === 'employment' && typeof item.employer === 'string';
  });
};

export const normalizeRentalListings = (input: unknown): RentalListing[] => {
  if (!Array.isArray(input)) return [];
  return input.filter((item): item is RentalListing => {
    return hasBaseFields(item) && item.category === 'rental' && (item.rentalType === 'temporary' || item.rentalType === 'long_term');
  });
};

export const getListingPosition = (listing: NorskListing): [number, number] => {
  return [listing.location.latitude, listing.location.longitude];
};

export const getListingPlace = (listing: NorskListing): string => {
  return listing.location.city || listing.location.municipality || listing.location.region || 'Norway';
};

export const getSourceLabel = (source: NorskListing['source']): string => {
  const labels: Record<NorskListing['source'], string> = {
    eures: 'EURES',
    finn: 'FINN.no',
    airbnb: 'Airbnb',
    marcos_perren: 'Marcos Perren',
    other: 'Otra fuente',
  };
  return labels[source];
};

export const formatNok = (amount?: number): string => {
  if (typeof amount !== 'number') return 'Precio no informado';
  return `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(amount)} NOK`;
};

export const formatDate = (date?: string): string => {
  if (!date) return 'No informado';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(parsed);
};

export const formatEmploymentTerm = (value?: string): string | undefined => {
  if (!value) return undefined;
  const labels: Record<string, string> = {
    full_time: 'Tiempo completo',
    part_time: 'Tiempo parcial',
    permanent: 'Indefinido',
    temporary: 'Temporal',
    contract: 'Contrato',
    freelance: 'Freelance',
  };
  return labels[value] || value.replace(/_/g, ' ');
};

export const getEmploymentSummary = (job: JobPosting): string => {
  return [job.employer, job.occupation, formatEmploymentTerm(job.employmentType), formatEmploymentTerm(job.contractType)].filter(Boolean).join(' · ');
};

export const getRentalSummary = (rental: RentalListing): string => {
  const parts = [
    rental.rentalType === 'temporary' ? 'Temporal' : 'Largo plazo',
    rental.rooms ? `${rental.rooms} hab.` : undefined,
    rental.sizeM2 ? `${rental.sizeM2} m²` : undefined,
    rental.furnished === undefined ? undefined : rental.furnished ? 'Amueblado' : 'Sin amueblar',
  ];
  return parts.filter(Boolean).join(' · ');
};

export const getRentalPriceLabel = (rental: RentalListing): string => {
  if (typeof rental.priceNok !== 'number' || !rental.pricePeriod) return 'Precio no informado';
  const periodLabels = { night: 'noche', week: 'semana', month: 'mes' };
  return `${formatNok(rental.priceNok)} / ${periodLabels[rental.pricePeriod]}`;
};

export const isListingInViewport = (listing: NorskListing, bounds: MapViewportBounds): boolean => {
  const { latitude, longitude } = listing.location;
  const withinLatitude = latitude >= bounds.south && latitude <= bounds.north;
  const withinLongitude = bounds.west <= bounds.east
    ? longitude >= bounds.west && longitude <= bounds.east
    : longitude >= bounds.west || longitude <= bounds.east;
  return withinLatitude && withinLongitude;
};

export const filterListingsByViewport = <T extends NorskListing>(listings: T[], bounds: MapViewportBounds | null): T[] => {
  if (!bounds) return listings;
  return listings.filter((listing) => isListingInViewport(listing, bounds));
};

const normalizeEmployerName = (value?: string): string => {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9æøå\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token && !['as', 'asa', 'ab', 'da', 'ans', 'ks', 'sa', 'ba', 'hf', 'kf', 'aas', 'drift', 'norge', 'norway'].includes(token))
    .join(' ')
    .trim();
};

const employerNamesMatch = (leadName: string, offerName: string): boolean => {
  if (!leadName || !offerName) return false;
  if (leadName === offerName) return true;
  const shorter = leadName.length <= offerName.length ? leadName : offerName;
  const longer = leadName.length <= offerName.length ? offerName : leadName;
  return shorter.length >= 5 && longer.includes(shorter);
};

const COVERAGE_RADIUS_KM = 30;

export interface LeadOfferCandidate {
  id: string;
  employer?: string;
  latitude: number;
  longitude: number;
}

/**
 * Finds the active advertised Job Posting covering an Employer Lead, if any.
 * A cover requires a similar employer name within the same labor area, so
 * chain employers in different cities do not cross-cover.
 */
export const findCoveringOffer = <T extends LeadOfferCandidate>(
  lead: LeadOfferCandidate,
  offers: T[],
): T | null => {
  const leadName = normalizeEmployerName(lead.employer);
  if (!leadName) return null;
  for (const offer of offers) {
    const offerName = normalizeEmployerName(offer.employer);
    if (!employerNamesMatch(leadName, offerName)) continue;
    const distance = distanceKm([lead.latitude, lead.longitude], [offer.latitude, offer.longitude]);
    if (distance <= COVERAGE_RADIUS_KM) return offer;
  }
  return null;
};

const escapeHtmlText = (value: string): string => {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] || character);
};

/**
 * Escapes text for HTML rendering and converts emails and URLs into anchors.
 * Emails become mailto: links; URLs open in a new tab.
 */
export const linkifyTextToHtml = (text: string): string => {
  const escaped = escapeHtmlText(text);
  const pattern = /(https?:\/\/[^\s<]+|www\.[^\s<]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
  return escaped.replace(pattern, (match) => {
    const trailing = match.match(/[.,;:!?)\]]+$/)?.[0] || '';
    const core = match.slice(0, match.length - trailing.length);
    if (core.includes('@') && !core.startsWith('http')) {
      return `<a href="mailto:${core}" class="font-medium text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900">${core}</a>${trailing}`;
    }
    const href = core.startsWith('http') ? core : `https://${core}`;
    return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="font-medium text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900">${core}</a>${trailing}`;
  });
};
