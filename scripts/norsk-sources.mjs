export const EURES_JOBS_PUBLIC_URL = 'https://europa.eu/eures/portal/jv-se/search?page=1&resultsPerPage=10&orderBy=BEST_MATCH&locationCodes=no&sector=o,s,i,t&previousPageType=findJob&lang=es';
export const FINN_JOBS_PUBLIC_URL = 'https://www.finn.no/job/search?industry=3&industry=27&industry=41&industry=56&industry=6&industry=53&industry=51&location=0.20001';
export const FINN_RENTALS_PUBLIC_URL = 'https://www.finn.no/map/realestate/lettings?lat=64.69258&lon=14.17845&price_to=19000&property_type=3&property_type=4&results=true&zoom=3';

export const EURES_SEARCH_API_URL = 'https://europa.eu/eures/api/jv-searchengine/public/jv-search/search';
export const FINN_RENTALS_SEARCH_API_URL = 'https://www.finn.no/map/podium-resource/content/api/search/realestate/SEARCH_ID_REALESTATE_LETTINGS?price_to=19000&property_type=3&property_type=4&include_suggestions=false&rows=300';

export const NORSK_SOURCES = [
  {
    id: 'eures-jobs',
    label: 'EURES empleos',
    publicUrl: EURES_JOBS_PUBLIC_URL,
    dataUrl: EURES_SEARCH_API_URL,
  },
  {
    id: 'finn-jobs',
    label: 'FINN empleos',
    publicUrl: FINN_JOBS_PUBLIC_URL,
    dataUrl: FINN_JOBS_PUBLIC_URL,
  },
  {
    id: 'finn-rentals',
    label: 'FINN alquileres',
    publicUrl: FINN_RENTALS_PUBLIC_URL,
    dataUrl: FINN_RENTALS_SEARCH_API_URL,
  },
];
