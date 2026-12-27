<script setup lang="ts">
import { computed } from 'vue';
import type { ListingApplicationStatus } from '@/types/norsk';
import { APPLICATION_STATUS_OPTIONS, APPLICATION_STATUS_VISUALS } from '@/utils/applicationStatus';

const props = defineProps<{
  status: ListingApplicationStatus;
}>();

const label = computed(() => {
  return APPLICATION_STATUS_OPTIONS.find((option) => option.value === props.status)?.label || props.status;
});
const visual = computed(() => APPLICATION_STATUS_VISUALS[props.status]);
</script>

<template>
  <span
    v-show="status !== 'none'"
    class="inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-4 shadow-sm"
    :class="visual.badgeClass">
    <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="visual.dotClass" aria-hidden="true" />
    {{ label }}
  </span>
</template>
