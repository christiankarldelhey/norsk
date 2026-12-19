import { defineStore } from 'pinia';
import type { MapStoreState, MapViewportBounds, zoom, center, bbox, ListingCategory, NorskListing } from '@/types/norsk';

export const useMapStore = defineStore('map', {
  state: () => ({
    zoom: 5,
    center: [64.5, 11.5] as center,
    viewportBounds: null,
    selectedListing: null,
    detailOpen: false,
    mobileDetailOpen: false,
    selectedCategory: 'employment',
    sidebarExpanded: true,
    visibleCategories: {
      employment: true,
      rental: true,
    },
    flyToTarget: null as { center: center; zoom?: zoom; bbox?: bbox } | null,
  }) as MapStoreState,
  actions: {
    setCategory(category: ListingCategory, expanded = true): void {
      this.selectedCategory = category;
      this.sidebarExpanded = expanded;
      this.detailOpen = false;
    },
    setSelectedCategory(category: ListingCategory): void {
      this.selectedCategory = category;
    },
    setVisibleCategories(visibility: Record<ListingCategory, boolean>): void {
      this.visibleCategories.employment = Boolean(visibility.employment);
      this.visibleCategories.rental = Boolean(visibility.rental);

      if (this.selectedListing && !this.visibleCategories[this.selectedListing.category]) {
        this.clearSelectedListing();
      }

      if (!this.visibleCategories[this.selectedCategory]) {
        if (this.visibleCategories.employment) this.selectedCategory = 'employment';
        else if (this.visibleCategories.rental) this.selectedCategory = 'rental';
        this.detailOpen = false;
      }
    },
    setSidebarExpanded(expanded: boolean): void {
      this.sidebarExpanded = expanded;
      if (!expanded) this.detailOpen = false;
    },
    selectListing(listing: NorskListing, openDetail = true): void {
      this.selectedListing = listing;
      this.detailOpen = openDetail;
      if (openDetail) this.sidebarExpanded = true;
    },
    openMobileListing(listing: NorskListing): void {
      this.selectedListing = listing;
      this.mobileDetailOpen = true;
      this.sidebarExpanded = false;
    },
    closeDetail(): void {
      this.detailOpen = false;
      this.mobileDetailOpen = false;
    },
    clearSelectedListing(): void {
      this.selectedListing = null;
      this.detailOpen = false;
      this.mobileDetailOpen = false;
    },
    setCategoryVisibility(category: ListingCategory, visible: boolean): void {
      this.visibleCategories[category] = visible;

      if (visible) {
        if (!this.visibleCategories[this.selectedCategory]) {
          this.selectedCategory = category;
          this.detailOpen = false;
        }
        return;
      }

      if (this.selectedListing?.category === category) {
        this.clearSelectedListing();
      }

      const otherCategory: ListingCategory = category === 'employment' ? 'rental' : 'employment';
      if (this.selectedCategory === category && this.visibleCategories[otherCategory]) {
        this.selectedCategory = otherCategory;
        this.detailOpen = false;
      }
    },
    toggleCategoryVisibility(category: ListingCategory): void {
      this.setCategoryVisibility(category, !this.visibleCategories[category]);
    },
    setZoom(newZoom: zoom): void {
      this.zoom = newZoom;
    },
    setCenter(newCenter: center): void {
      this.center = newCenter;
    },
    setViewportBounds(bounds: MapViewportBounds): void {
      this.viewportBounds = bounds;
    },
    triggerFlyTo(center: center, zoom?: zoom, bbox?: bbox) {
      this.flyToTarget = { center, zoom, bbox };
    },
    clearFlyToTarget() {
      this.flyToTarget = null;
    },
  },
});
