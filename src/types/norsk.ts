export type ListingCategory = 'employment' | 'rental';
export type ListingSource = 'eures' | 'finn' | 'airbnb' | 'marcos_perren' | 'other';
export type ListingZoneId =
  | 'oslo_area'
  | 'bergen_area'
  | 'stavanger_area'
  | 'trondheim_area'
  | 'kristiansand_area'
  | 'lofoten'
  | 'tromso_area'
  | 'other';
export type LocationPrecision = 'exact' | 'approximate';
export type RentalType = 'temporary' | 'long_term';
export type PricePeriod = 'night' | 'week' | 'month';
export type ActiveListingApplicationStatus = 'applied' | 'in_progress' | 'rejected';
export type ListingApplicationStatus = 'none' | ActiveListingApplicationStatus;
export type ListingApplicationStatusFilter = 'all' | 'active' | 'rejected';

export interface ListingLocation {
  latitude: number;
  longitude: number;
  city?: string;
  municipality?: string;
  region?: string;
  country: 'Norway';
  precision: LocationPrecision;
}

interface BaseListing {
  id: string;
  category: ListingCategory;
  title: string;
  description: string;
  location: ListingLocation;
  source: ListingSource;
  sourceUrl: string;
  publishedAt: string;
  imageUrl?: string;
  favorite?: boolean;
  unavailable?: boolean;
  originalTitle?: string;
  originalDescription?: string;
  originalLanguage?: string;
}

export interface JobPosting extends BaseListing {
  category: 'employment';
  employer: string;
  occupation?: string;
  originalOccupation?: string;
  employmentType?: string;
  contractType?: string;
  salaryMinNokMonthly?: number;
  salaryMaxNokMonthly?: number;
  salaryText?: string;
  expiresAt?: string;
  jobCategories?: string[];
  industryLabels?: string[];
  keywords?: string[];
  numberOfPositions?: number;
  euresId?: string;
}

export interface ListingTranslation {
  sourceHash: string;
  language: string;
  title: string;
  occupation?: string;
  description: string;
  jobCategories?: string[];
}

export type ListingTranslations = Record<string, ListingTranslation>;

export interface RentalListing extends BaseListing {
  category: 'rental';
  rentalType: RentalType;
  priceNok?: number;
  pricePeriod?: PricePeriod;
  estimatedMonthlyNok?: number;
  rooms?: number;
  sizeM2?: number;
  furnished?: boolean;
  availableFrom?: string;
  availableTo?: string;
  images?: string[];
}

export type NorskListing = JobPosting | RentalListing;

export type zoom = number;
export type center = [number, number];
export type bbox = [number, number, number, number] | null;

export type MapViewportBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

export type MapStoreState = {
  zoom: zoom;
  center: center;
  viewportBounds: MapViewportBounds | null;
  selectedListing: NorskListing | null;
  detailOpen: boolean;
  mobileDetailOpen: boolean;
  selectedCategory: ListingCategory;
  sidebarExpanded: boolean;
  visibleCategories: Record<ListingCategory, boolean>;
  flyToTarget: { center: center; zoom?: zoom; bbox?: bbox } | null;
};
