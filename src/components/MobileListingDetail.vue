<script setup lang="ts">
import { Sheet, SheetContent } from '@/components/ui/sheet';
import ListingDetail from './ListingDetail.vue';
import { useMapStore } from '../store/mapStore';

const mapStore = useMapStore();

defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [];
}>();

const close = () => {
  mapStore.closeDetail();
  emit('update:open');
};

const backToList = () => {
  mapStore.closeDetail();
  mapStore.setSidebarExpanded(true);
};
</script>

<template>
  <div class="mobile-sheet block md:hidden">
    <Sheet :open="open" @update:open="close">
      <SheetContent side="bottom" class="!z-9999 mb-12 h-[72vh] w-full overflow-y-auto overflow-x-hidden bg-background p-0">
        <ListingDetail
          v-if="mapStore.selectedListing"
          :listing="mapStore.selectedListing"
          @back="backToList" />
      </SheetContent>
    </Sheet>
  </div>
</template>
