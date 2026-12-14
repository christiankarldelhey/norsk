<script setup lang="ts">
import { computed } from 'vue';
import { Briefcase, Home, XIcon } from 'lucide-vue-next';
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import ListingList from './ListingList.vue';
import { useMapStore } from '../store/mapStore';
import type { JobPosting, NorskListing, RentalListing } from '@/types/norsk';

const props = defineProps<{
  jobPostings: JobPosting[];
  rentalListings: RentalListing[];
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [];
}>();

const mapStore = useMapStore();

const activeListings = computed<NorskListing[]>(() => {
  return mapStore.selectedCategory === 'employment' ? props.jobPostings : props.rentalListings;
});

const openDetail = (listing: NorskListing) => {
  mapStore.openMobileListing(listing);
};
</script>

<template>
  <div class="mobile-sheet block md:hidden">
    <Sheet :open="props.open" @update:open="emit('update:open')">
      <SheetContent side="bottom" data-list-scroll-container class="!z-9999 mb-12 h-[62vh] w-full overflow-y-auto overflow-x-hidden bg-background p-0">
        <SheetHeader class="sticky top-0 z-10 border-b bg-background p-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex gap-2">
              <Button
                type="button"
                size="sm"
                class="rounded-full"
                :class="mapStore.selectedCategory === 'employment' ? 'bg-blue-600 text-white hover:bg-blue-600' : 'bg-gray-100 text-primary hover:bg-gray-200'"
                @click="mapStore.setCategory('employment', true)">
                <Briefcase class="mr-1 h-4 w-4" /> Empleo
              </Button>
              <Button
                type="button"
                size="sm"
                class="rounded-full"
                :class="mapStore.selectedCategory === 'rental' ? 'bg-emerald-600 text-white hover:bg-emerald-600' : 'bg-gray-100 text-primary hover:bg-gray-200'"
                @click="mapStore.setCategory('rental', true)">
                <Home class="mr-1 h-4 w-4" /> Alquileres
              </Button>
            </div>
            <button type="button" title="Cerrar panel" class="cursor-pointer p-1" @click="emit('update:open')">
              <XIcon class="h-5 w-5" />
            </button>
          </div>
        </SheetHeader>

        <ListingList
          :listings="activeListings"
          :category="mapStore.selectedCategory"
          @select="openDetail" />
      </SheetContent>
    </Sheet>
  </div>
</template>
