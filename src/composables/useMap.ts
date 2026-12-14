import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export function useMap() {
  window.L = L;

  const cartoKey = import.meta.env.VITE_CARTO_API_KEY
    ? `?key=${import.meta.env.VITE_CARTO_API_KEY}`
    : '';
  const carto = (style: string) =>
    `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png${cartoKey}`;

  const mapsList = {
    carto: carto('light_all'),
  };

  const initializeLeaflet = () => {
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: new URL('leaflet/dist/images/marker-icon-2x.png', import.meta.url).href,
      iconUrl: new URL('leaflet/dist/images/marker-icon.png', import.meta.url).href,
      shadowUrl: new URL('leaflet/dist/images/marker-shadow.png', import.meta.url).href,
    });
  };

  return {
    initializeLeaflet,
    mapsList,
  };
}
