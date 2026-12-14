<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { Briefcase, Home, List } from 'lucide-vue-next';
import type { ListingCategory } from '@/types/norsk';
import { useMapStore } from '../store/mapStore';

const mapStore = useMapStore();

const categoryControlClass = (category: ListingCategory) => {
  if (!mapStore.visibleCategories[category]) return 'text-primary/40 opacity-60';
  return category === 'employment'
    ? '!bg-blue-600 !text-white hover:!bg-blue-700'
    : '!bg-emerald-600 !text-white hover:!bg-emerald-700';
};

const categoryControlTitle = (category: ListingCategory) => {
  const label = category === 'employment' ? 'empleos' : 'alquileres';
  return mapStore.visibleCategories[category] ? `Ocultar ${label} del mapa` : `Mostrar ${label} en el mapa`;
};
</script>

<template>
  <div class="flex flex-row justify-center gap-2">
    <Button
      type="button"
      :title="categoryControlTitle('employment')"
      :aria-pressed="mapStore.visibleCategories.employment"
      class="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white p-2 text-primary transition-colors hover:bg-white"
      :class="categoryControlClass('employment')"
      @click="mapStore.toggleCategoryVisibility('employment')">
      <Briefcase class="h-5 w-5" />
      <span class="text-xs font-semibold">Empleo</span>
    </Button>
    <Button
      type="button"
      :title="categoryControlTitle('rental')"
      :aria-pressed="mapStore.visibleCategories.rental"
      class="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white p-2 text-primary transition-colors hover:bg-white"
      :class="categoryControlClass('rental')"
      @click="mapStore.toggleCategoryVisibility('rental')">
      <Home class="h-5 w-5" />
      <span class="text-xs font-semibold">Alquileres</span>
    </Button>
    <Button
      type="button"
      :title="mapStore.sidebarExpanded ? 'Cerrar panel de listas' : 'Abrir panel de listas'"
      :aria-pressed="mapStore.sidebarExpanded"
      class="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 p-2 text-primary ring-1 ring-slate-200 transition-colors hover:bg-slate-200"
      :class="{ '!bg-slate-700 !text-white hover:!bg-slate-800': mapStore.sidebarExpanded }"
      @click="mapStore.setSidebarExpanded(!mapStore.sidebarExpanded)">
      <List class="h-5 w-5" />
      <span class="text-xs font-semibold">Lista</span>
    </Button>
  </div>
</template>
