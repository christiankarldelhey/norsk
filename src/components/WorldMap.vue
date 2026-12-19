<script setup lang="ts">
import L from 'leaflet';
import { LMap, LTileLayer } from '@vue-leaflet/vue-leaflet';
import 'leaflet.markercluster';
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import Spinner from './Spinner.vue';
import type { bbox, center, NorskListing } from '@/types/norsk';
import { useMap } from '../composables/useMap';
import { useListings } from '../composables/useListings';
import { useMobile } from '../composables/useMobile';
import { useMapStore } from '../store/mapStore';
import { getListingPlace, getListingPosition, getRentalPriceLabel } from '@/utils/listings';

const props = defineProps<{
  listings: NorskListing[],
}>();

const { isMobile } = useMobile();
const mapStore = useMapStore();
const { initializeLeaflet, mapsList } = useMap();
const { listingsLoading } = useListings();
const mapRef = useTemplateRef<any>('mapRef');
const mapReady = computed(() => mapStore.center.length === 2);
const isReady = computed(() => mapReady.value);

const markerIcons = {
  employment: {
    color: '#2563eb',
    selectedColor: '#1d4ed8',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>',
  },
  rental: {
    color: '#059669',
    selectedColor: '#047857',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  },
};

const getMarkerIcon = (listing: NorskListing, selected = false): L.Icon<L.IconOptions> => {
  const config = markerIcons[listing.category];
  const size = selected ? 38 : 32;
  const color = listing.unavailable ? '#64748b' : selected ? config.selectedColor : config.color;

  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:3px solid white;box-shadow:0 8px 20px rgba(15,23,42,.28);display:flex;align-items:center;justify-content:center;transform:translateZ(0);">${config.svg}</div>`,
    className: 'norsk-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  }) as unknown as L.Icon<L.IconOptions>;
};

const createClusterIcon = (cluster: any): L.DivIcon => {
  const childMarkers = cluster.getAllChildMarkers() as L.Marker[];
  const total = cluster.getChildCount();
  const employmentCount = childMarkers.filter((marker) => (marker as any).norskCategory === 'employment').length;
  const rentalCount = total - employmentCount;
  const employmentDegrees = Math.round((employmentCount / total) * 360);
  const background = employmentCount && rentalCount
    ? `conic-gradient(${markerIcons.employment.color} 0deg ${employmentDegrees}deg, ${markerIcons.rental.color} ${employmentDegrees}deg 360deg)`
    : employmentCount
      ? markerIcons.employment.color
      : markerIcons.rental.color;
  const size = total < 10 ? 38 : total < 100 ? 44 : total < 1000 ? 50 : 56;
  const innerSize = size - 13;
  const fontSize = total >= 1000 ? 12 : 13;

  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${background};border:3px solid rgba(255,255,255,.95);box-shadow:0 8px 22px rgba(15,23,42,.25);display:flex;align-items:center;justify-content:center;"><div style="width:${innerSize}px;height:${innerSize}px;border-radius:9999px;background:rgba(255,255,255,.95);display:flex;align-items:center;justify-content:center;color:#1e293b;font-size:${fontSize}px;font-weight:800;line-height:1;">${total}</div></div>`,
    className: 'marker-cluster norsk-cluster-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

let clusterLayer: any = null;
const markersById = new Map<string, L.Marker>();
const markerCacheById = new Map<string, L.Marker>();

const escapeHtml = (value: string): string => {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  };
  return value.replace(/[&<>'"]/g, (character) => entities[character] || character);
};

const createPopupContent = (listing: NorskListing): HTMLElement => {
  const config = markerIcons[listing.category];
  const meta = listing.category === 'rental' ? getRentalPriceLabel(listing) : listing.employer;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'block w-64 cursor-pointer rounded-lg text-left';
  button.innerHTML = `
    <span class="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-primary">
      <span>${escapeHtml(getListingPlace(listing))}</span>
    </span>
    <span class="mb-2 flex items-start gap-2">
      <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${listing.category === 'employment' ? 'bg-blue-600' : 'bg-emerald-600'}">
        ${config.svg}
      </span>
      <span class="min-w-0">
        <span class="line-clamp-2 text-sm font-semibold leading-snug text-primary">${escapeHtml(listing.title)}</span>
        <span class="mt-1 block text-xs font-medium ${listing.category === 'employment' ? 'text-blue-700' : 'text-emerald-700'}">${escapeHtml(meta)}</span>
      </span>
    </span>
    <span class="mt-2 block text-xs font-semibold text-accent">Ver detalle →</span>`;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    openListingDetails(listing);
  });
  return button;
};

const renderListings = () => {
  const map = mapRef.value?.leafletObject;
  if (!map) return;

  if (!clusterLayer) {
    clusterLayer = (L as any).markerClusterGroup({
      chunkedLoading: true,
      chunkInterval: 80,
      chunkDelay: 15,
      maxClusterRadius: 55,
      iconCreateFunction: createClusterIcon,
    });
    clusterLayer.addTo(map);
  }

  clusterLayer.clearLayers();
  markersById.clear();
  if (!props.listings.length) return;

  const markers = props.listings.map((listing) => {
    let marker = markerCacheById.get(listing.id);
    if (!marker) {
      marker = L.marker(getListingPosition(listing), { icon: getMarkerIcon(listing) });
      (marker as any).norskCategory = listing.category;
      marker.on('click', () => selectMarker(listing));
      if (!isMobile.value) {
        marker.bindPopup(() => createPopupContent(listing), { className: 'norsk-popup' });
      }
      markerCacheById.set(listing.id, marker);
    }
    marker.setIcon(getMarkerIcon(listing, mapStore.selectedListing?.id === listing.id));
    markersById.set(listing.id, marker);
    return marker;
  });

  clusterLayer.addLayers(markers);
};

const updateMapViewState = () => {
  if (mapStore.flyToTarget || !mapRef.value?.leafletObject) return;
  const map = mapRef.value.leafletObject;
  const mapCenter = map.getCenter();
  const bounds = map.getBounds();
  mapStore.setCenter([mapCenter.lat, mapCenter.lng]);
  mapStore.setZoom(map.getZoom());
  mapStore.setViewportBounds({
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  });
};

const applyFlyToTarget = (target: { center: center; zoom?: number; bbox?: bbox }) => {
  const map = mapRef.value?.leafletObject;
  if (!map || !target) return;

  if (target.bbox) {
    map.fitBounds(L.latLngBounds(
      [target.bbox[1], target.bbox[0]],
      [target.bbox[3], target.bbox[2]]
    ), { padding: [32, 32], maxZoom: 13 });
    const currentCenter = map.getCenter();
    mapStore.setZoom(map.getZoom());
    mapStore.setCenter([currentCenter.lat, currentCenter.lng]);
  } else {
    map.flyTo(target.center, target.zoom ?? 10, {
      animate: true,
      duration: 1.6,
      easeLinearity: 0.1,
    });
    mapStore.setZoom(target.zoom ?? 10);
    mapStore.setCenter(target.center);
  }
  mapStore.clearFlyToTarget();
  updateMapViewState();
};

const onMapReady = () => {
  const map = mapRef.value?.leafletObject;
  if (!map) return;
  if (!isMobile.value) {
    map.zoomControl.setPosition('bottomright');
  } else {
    map.removeControl(map.zoomControl);
  }
  renderListings();
  updateMapViewState();
  if (mapStore.flyToTarget) applyFlyToTarget(mapStore.flyToTarget);
};

const openListingDetails = (listing: NorskListing) => {
  mapRef.value?.leafletObject.closePopup();
  mapStore.setCategory(listing.category, true);
  mapStore.selectListing(listing, true);
};

const selectMarker = (listing: NorskListing) => {
  if (isMobile.value) {
    mapStore.openMobileListing(listing);
    return;
  }
  mapStore.selectListing(listing, false);
};

watch(
  () => props.listings,
  () => renderListings(),
  { flush: 'post' }
);

watch(
  () => mapStore.selectedListing,
  (selected, previous) => {
    if (previous) {
      const previousMarker = markersById.get(previous.id);
      previousMarker?.setIcon(getMarkerIcon(previous, false));
    }
    if (selected) {
      const selectedMarker = markersById.get(selected.id);
      selectedMarker?.setIcon(getMarkerIcon(selected, true));
    }
  }
);

watch(
  () => mapStore.flyToTarget,
  (target) => {
    if (!target) return;
    applyFlyToTarget(target);
  }
);

watch(
  () => mapStore.sidebarExpanded,
  () => {
    setTimeout(() => {
      mapRef.value?.leafletObject?.invalidateSize();
      updateMapViewState();
    }, 120);
  }
);

onMounted(() => {
  initializeLeaflet();
});

onBeforeUnmount(() => {
  const map = mapRef.value?.leafletObject;
  if (map && clusterLayer) map.removeLayer(clusterLayer);
  clusterLayer = null;
  markersById.clear();
  markerCacheById.clear();
});
</script>

<template>
  <l-map
    v-if="isReady"
    ref="mapRef"
    v-model:zoom="mapStore.zoom"
    :center="mapStore.center"
    @moveend="updateMapViewState"
    @zoomend="updateMapViewState"
    @ready="onMapReady">
    <l-tile-layer
      :url="mapsList.carto"
      layer-type="base"
      name="map"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    />

  </l-map>

  <div v-if="listingsLoading" class="pointer-events-none absolute inset-0 z-100000 flex items-center justify-center bg-white/35 backdrop-blur-[1px]">
    <div class="flex flex-col items-center rounded-2xl bg-white/95 px-6 py-5 shadow-lg ring-1 ring-black/5">
      <p class="text-base font-medium text-primary">Cargando datos de Noruega…</p>
      <Spinner class="mt-2" />
    </div>
  </div>

  <div v-if="!isReady" class="flex h-full w-full items-center justify-center bg-background">
    <div class="flex flex-col items-center">
      <p class="text-base text-primary">{{ $t('loading_map') }}</p>
      <Spinner class="mt-2" />
    </div>
  </div>
</template>

<style scoped>
:deep(.leaflet-container) {
  width: 100%;
  height: 100%;
  z-index: 1;
}

:deep(.leaflet-pane.leaflet-popup-pane) {
  z-index: 100000 !important;
}

:deep(.norsk-marker) {
  background: transparent;
  border: 0;
}
</style>
