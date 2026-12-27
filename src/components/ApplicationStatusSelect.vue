<script setup lang="ts">
import { computed } from 'vue';
import { ChevronDown } from 'lucide-vue-next';
import type { ListingApplicationStatus } from '@/types/norsk';
import { APPLICATION_STATUS_OPTIONS, APPLICATION_STATUS_VISUALS } from '@/utils/applicationStatus';

const model = defineModel<ListingApplicationStatus>({ required: true });

const visual = computed(() => APPLICATION_STATUS_VISUALS[model.value]);
</script>

<template>
  <div class="relative min-w-0">
    <span
      class="pointer-events-none absolute left-2.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full"
      :class="visual.dotClass"
      aria-hidden="true" />
    <select
      v-model="model"
      aria-label="Estado de aplicación"
      class="h-10 w-full cursor-pointer appearance-none rounded-md border-2 py-0 pl-7 pr-8 text-xs font-semibold shadow-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-slate-400"
      :class="visual.selectClass">
      <option v-for="option in APPLICATION_STATUS_OPTIONS" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <ChevronDown class="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
  </div>
</template>
