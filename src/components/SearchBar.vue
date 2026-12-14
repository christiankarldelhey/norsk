<script setup lang="ts">
import { ref, watch } from 'vue';
import { Input } from '@/components/ui/input';
import { MapPin } from 'lucide-vue-next';
import { useSearchLocation } from '../composables/useSearchLocation';
import type { GeoFeature } from '../composables/useSearchLocation';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { center, bbox } from '@/types/norsk';
import { useMapStore } from '../store/mapStore';
import { useMobile } from '../composables/useMobile';

const { isMobile } = useMobile();
const mapStore = useMapStore();
const { autocompleteSearchLocation } = useSearchLocation();

const term = ref('');
const isPopoverOpen = ref(false);
const autocompleteResults = ref<GeoFeature[] | null>(null);

const handleAutocomplete = async () => {
  if (term.value.trim().length < 2) {
    autocompleteResults.value = null;
    isPopoverOpen.value = false;
    return;
  }
  const results = await autocompleteSearchLocation(term.value);
  autocompleteResults.value = results || null;
  isPopoverOpen.value = Boolean(results?.length);
};

const closeAndGoToLocation = (coordinates: center, bbox?: bbox) => {
  term.value = '';
  autocompleteResults.value = null;
  isPopoverOpen.value = false;
  const [lng, lat] = coordinates;
  mapStore.triggerFlyTo([lat, lng], 11, bbox);
};

watch(term, (newValue) => {
  if (!newValue) isPopoverOpen.value = false;
});
</script>

<template>
  <Popover v-model:open="isPopoverOpen">
    <div
      class="fixed top-5 z-9999 flex items-center"
      :class="isMobile ? 'right-2' : 'right-5'">
      <div
        class="relative rounded-xl bg-white shadow-lg ring-1 ring-black/5"
        :class="isMobile ? 'w-52' : 'w-80'">
        <PopoverTrigger as-child>
          <Input
            v-model="term"
            autocomplete="off"
            id="search"
            type="text"
            :placeholder="$t('search_placeholder')"
            class="w-full border-0 pl-10 shadow-none focus-visible:ring-0"
            @keyup="handleAutocomplete" />
        </PopoverTrigger>
        <span class="absolute left-3 top-1/2 -translate-y-1/2">
          <MapPin class="h-4 w-4 text-muted-foreground" />
        </span>
      </div>

      <PopoverContent
        v-if="autocompleteResults && autocompleteResults.length > 0"
        class="z-9999 rounded-xl bg-white shadow-lg"
        :class="isMobile ? 'w-60' : 'w-80'"
        side="bottom"
        align="start">
        <ul>
          <li
            v-for="result in autocompleteResults"
            :key="result.properties.place_id"
            class="cursor-pointer rounded-lg p-2 text-sm hover:bg-gray-100"
            @click="closeAndGoToLocation(result.geometry.coordinates, result.bbox)">
            {{ result.properties.address_line1 }},
            {{ result.properties.city ? result.properties.city + ', ' : '' }}
            {{ result.properties.country ?? '' }}
          </li>
        </ul>
      </PopoverContent>
    </div>
  </Popover>
</template>
