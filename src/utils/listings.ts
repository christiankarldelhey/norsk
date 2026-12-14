import type { JobPosting, ListingCategory, ListingTranslations, NorskListing, RentalListing } from '@/types/norsk';

const validSources = new Set(['eures', 'finn', 'airbnb', 'other']);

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
  const parsed = new Date(date);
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

export interface ListingGroup<T extends NorskListing> {
  place: string;
  listings: T[];
}

export const groupListingsByPlace = <T extends NorskListing>(listings: T[], category: ListingCategory): ListingGroup<T>[] => {
  const groups = listings.reduce<Record<string, T[]>>((accumulator, listing) => {
    const place = getListingPlace(listing);
    accumulator[place] = accumulator[place] || [];
    accumulator[place].push(listing);
    return accumulator;
  }, {});

  return Object.entries(groups)
    .map(([place, groupListings]) => ({
      place,
      listings: [...groupListings].sort((a, b) => {
        if (category === 'employment') {
          return (b.publishedAt || '').localeCompare(a.publishedAt || '');
        }
        const aPrice = (a as RentalListing).estimatedMonthlyNok ?? Number.POSITIVE_INFINITY;
        const bPrice = (b as RentalListing).estimatedMonthlyNok ?? Number.POSITIVE_INFINITY;
        return aPrice - bPrice;
      }),
    }))
    .sort((a, b) => b.listings.length - a.listings.length || a.place.localeCompare(b.place));
};
