<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { ArrowLeft, ExternalLink, Heart, Languages, MapPin } from 'lucide-vue-next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import ApplicationStatusBadge from './ApplicationStatusBadge.vue';
import ApplicationStatusSelect from './ApplicationStatusSelect.vue';
import type { ListingApplicationStatus, NorskListing } from '@/types/norsk';
import { useApplicationStatuses } from '../composables/useApplicationStatuses';
import { useFavorites } from '../composables/useFavorites';
import { useListings } from '../composables/useListings';
import { useMapStore } from '../store/mapStore';
import {
  formatDate,
  formatEmploymentTerm,
  formatNok,
  getJobCategoryLabel,
  getListingPlace,
  getRentalPriceLabel,
  getSourceLabel,
  linkifyTextToHtml,
} from '@/utils/listings';

const props = defineProps<{
  listing: NorskListing;
}>();

const emit = defineEmits<{
  back: [];
}>();

const job = computed(() => props.listing.category === 'employment' ? props.listing : null);
const rental = computed(() => props.listing.category === 'rental' ? props.listing : null);
const heroImage = computed(() => props.listing.imageUrl || rental.value?.images?.[0]);
const showOriginal = shallowRef(false);
const { isFavorite, toggleFavorite } = useFavorites();
const { getApplicationStatus, setApplicationStatus } = useApplicationStatuses();
const { getCoveringOffer } = useListings();
const mapStore = useMapStore();

const isListingFavorite = computed(() => isFavorite(props.listing.id));
const listingApplicationStatus = computed<ListingApplicationStatus>({
  get: () => getApplicationStatus(props.listing.id),
  set: (status) => setApplicationStatus(props.listing.id, status),
});
const favoriteButtonLabel = computed(() => isListingFavorite.value ? 'Guardado en favoritos' : 'Guardar en favoritos');
const favoriteButtonClass = computed(() => {
  if (!isListingFavorite.value) return 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50';
  return props.listing.category === 'employment'
    ? 'border-blue-600 bg-blue-50 text-blue-700 hover:bg-blue-100'
    : 'border-emerald-600 bg-emerald-50 text-emerald-700 hover:bg-emerald-100';
});

const toggleListingFavorite = () => {
  toggleFavorite(props.listing.id);
};

watch(() => props.listing.id, () => {
  showOriginal.value = false;
});

const hasTranslation = computed(() => Boolean(
  props.listing.originalTitle &&
  props.listing.originalDescription &&
  props.listing.originalLanguage !== 'es'
));
const displayTitle = computed(() => showOriginal.value && props.listing.originalTitle ? props.listing.originalTitle : props.listing.title);
const displayDescription = computed(() => showOriginal.value && props.listing.originalDescription ? props.listing.originalDescription : props.listing.description);
const displayDescriptionHtml = computed(() => linkifyTextToHtml(displayDescription.value));
const isEmployerLead = computed(() => props.listing.source === 'marcos_perren');
const coveringOffer = computed(() => isEmployerLead.value ? getCoveringOffer(props.listing.id) : undefined);
const openCoveringOffer = () => {
  if (coveringOffer.value) mapStore.selectListing(coveringOffer.value, true);
};
const displayOccupation = computed(() => {
  if (!job.value) return '';
  return showOriginal.value && job.value.originalOccupation ? job.value.originalOccupation : job.value.occupation;
});
const originalLanguageLabel = computed(() => {
  const labels: Record<string, string> = {
    no: 'noruego',
    nn: 'noruego',
    nb: 'noruego',
    en: 'inglés',
    es: 'español',
    sv: 'sueco',
    da: 'danés',
    se: 'sami',
  };
  return labels[props.listing.originalLanguage || ''] || 'original';
});
const translationToggleLabel = computed(() => {
  return showOriginal.value ? 'Ver en español' : `Ver en ${originalLanguageLabel.value}`;
});

const categoryLabel = computed(() => props.listing.category === 'employment' ? 'Empleo' : 'Alquiler');
const locationLabel = computed(() => {
  const place = getListingPlace(props.listing);
  const precision = props.listing.location.precision === 'exact' ? 'ubicación exacta' : 'ubicación aproximada';
  return `${place} · ${precision}`;
});

const salaryLabel = computed(() => {
  if (!job.value) return '';
  if (job.value.salaryMinNokMonthly && job.value.salaryMaxNokMonthly) {
    return `${formatNok(job.value.salaryMinNokMonthly)} – ${formatNok(job.value.salaryMaxNokMonthly)} / mes`;
  }
  if (job.value.salaryMinNokMonthly) return `Desde ${formatNok(job.value.salaryMinNokMonthly)} / mes`;
  return job.value.salaryText || 'Salario no informado';
});
</script>

<template>
  <article class="flex min-h-0 flex-1 flex-col bg-white text-primary">
    <div class="shrink-0 border-b p-4">
      <button type="button" class="mb-3 flex items-center gap-1 text-xs font-semibold text-accent" @click="emit('back')">
        <ArrowLeft class="h-3.5 w-3.5" /> Volver a la lista
      </button>

      <div class="min-w-0">
        <div class="mb-1 flex flex-wrap items-center gap-2">
          <Badge :class="listing.category === 'employment' ? 'bg-blue-50 text-blue-700 hover:bg-blue-50' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50'">
            {{ categoryLabel }}
          </Badge>
          <Badge variant="outline" class="text-gray-600">{{ getSourceLabel(listing.source) }}</Badge>
          <Badge v-if="listing.unavailable" class="bg-slate-100 text-slate-700 hover:bg-slate-100">No disponible</Badge>
          <ApplicationStatusBadge :status="listingApplicationStatus" />
          <button
            v-if="hasTranslation"
            type="button"
            class="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600 transition-colors hover:bg-gray-200"
            @click="showOriginal = !showOriginal">
            <Languages class="h-3 w-3" /> {{ translationToggleLabel }}
          </button>
        </div>
        <h2 class="text-lg font-bold leading-tight">{{ displayTitle }}</h2>
        <p class="mt-1 flex items-center gap-1 text-xs text-gray-500">
          <MapPin class="h-3.5 w-3.5" /> {{ locationLabel }}
        </p>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto pb-8">
      <div v-if="heroImage" class="p-4 pb-0">
        <img :src="heroImage" :alt="displayTitle" class="h-48 w-full rounded-2xl object-cover" :class="{ grayscale: listing.unavailable }" />
      </div>

      <div class="space-y-5 p-4">
      <div v-if="listing.unavailable" class="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
        Este anuncio ya no está disponible en la fuente original. Conservamos la información guardada porque está en favoritos.
      </div>

      <div v-if="isEmployerLead" class="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-900">
        Este no es un anuncio de empleo publicado: es un contacto de prospección para enviar tu CV directamente.
      </div>

      <div v-if="coveringOffer" class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
        <p class="font-semibold">Este empleador tiene una oferta activa publicada.</p>
        <p class="mt-1">Te conviene aplicar por el canal oficial además de escribir directamente.</p>
        <button type="button" class="mt-2 font-bold underline decoration-amber-400 underline-offset-2 hover:text-amber-950" @click="openCoveringOffer">
          Ver la oferta: {{ coveringOffer.title }}
        </button>
      </div>

      <section>
        <h3 class="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Descripción</h3>
        <p class="whitespace-pre-line text-sm leading-relaxed text-gray-700" v-html="displayDescriptionHtml"></p>
      </section>

      <Separator />

      <section v-if="job" class="grid grid-cols-2 gap-4">
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Empleador</h3>
          <p class="mt-1 text-sm font-medium">{{ job.employer }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Ocupación</h3>
          <p class="mt-1 text-sm font-medium">{{ displayOccupation || 'No informada' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Jornada</h3>
          <p class="mt-1 text-sm font-medium">{{ formatEmploymentTerm(job.employmentType) || 'No informada' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Contrato</h3>
          <p class="mt-1 text-sm font-medium">{{ formatEmploymentTerm(job.contractType) || 'No informado' }}</p>
        </div>
        <div class="col-span-2">
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Salario</h3>
          <p class="mt-1 text-sm font-semibold text-blue-700">{{ salaryLabel }}</p>
        </div>
        <div v-if="job.jobCategories?.length" class="col-span-2">
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Tipo de trabajo</h3>
          <div class="mt-1 flex flex-wrap gap-1.5">
            <Badge v-for="category in job.jobCategories" :key="category" class="bg-blue-50 text-blue-700 hover:bg-blue-50">
              {{ getJobCategoryLabel(category) }}
            </Badge>
          </div>
        </div>
      </section>

      <section v-if="rental" class="grid grid-cols-2 gap-4">
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Tipo</h3>
          <p class="mt-1 text-sm font-medium">{{ rental.rentalType === 'temporary' ? 'Temporal' : 'Largo plazo' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Precio</h3>
          <p class="mt-1 text-sm font-semibold text-emerald-700">{{ getRentalPriceLabel(rental) }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Mensual estimado</h3>
          <p class="mt-1 text-sm font-medium">{{ rental.estimatedMonthlyNok ? formatNok(rental.estimatedMonthlyNok) : 'No comparable' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Tamaño</h3>
          <p class="mt-1 text-sm font-medium">{{ rental.sizeM2 ? `${rental.sizeM2} m²` : 'No informado' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Habitaciones</h3>
          <p class="mt-1 text-sm font-medium">{{ rental.rooms ?? 'No informado' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Amueblado</h3>
          <p class="mt-1 text-sm font-medium">{{ rental.furnished === undefined ? 'No informado' : rental.furnished ? 'Sí' : 'No' }}</p>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Disponible desde</h3>
          <p class="mt-1 text-sm font-medium">{{ formatDate(rental.availableFrom) }}</p>
        </div>
        <div v-if="rental.availableTo">
          <h3 class="text-xs font-bold uppercase tracking-wide text-gray-500">Disponible hasta</h3>
          <p class="mt-1 text-sm font-medium">{{ formatDate(rental.availableTo) }}</p>
        </div>
      </section>

    </div>
    </div>

    <footer class="shrink-0 border-t bg-white p-4 shadow-[0_-10px_24px_rgba(15,23,42,0.08)]">
      <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <p>
          <span class="font-bold uppercase tracking-wide text-gray-500">Publicado</span>
          <span class="ml-1 font-medium">{{ formatDate(listing.publishedAt) }}</span>
        </p>
        <p v-if="job?.expiresAt">
          <span class="font-bold uppercase tracking-wide text-gray-500">Expira</span>
          <span class="ml-1 font-medium">{{ formatDate(job.expiresAt) }}</span>
        </p>
      </div>

      <div class="grid grid-cols-[1.15fr_0.85fr] gap-2">
        <Button
          type="button"
          variant="outline"
          class="h-10 min-w-0 border px-3 text-xs font-semibold"
          :class="favoriteButtonClass"
          :aria-pressed="isListingFavorite"
          @click="toggleListingFavorite">
          <Heart class="mr-1.5 h-4 w-4" :class="{ 'fill-current': isListingFavorite }" />
          <span class="truncate">{{ favoriteButtonLabel }}</span>
        </Button>
        <ApplicationStatusSelect v-model="listingApplicationStatus" />
      </div>

      <Button v-if="listing.unavailable" type="button" disabled class="mt-2 h-11 w-full px-3 text-xs font-semibold">
        Anuncio no disponible
      </Button>
      <Button v-else as-child class="mt-2 h-11 w-full bg-accent px-3 text-xs font-semibold text-white hover:bg-accent/90">
        <a :href="listing.sourceUrl" target="_blank" rel="noopener noreferrer">
          {{ isEmployerLead ? 'Ver sitio web' : 'Ver anuncio original' }} <ExternalLink class="ml-1.5 h-4 w-4" />
        </a>
      </Button>
    </footer>
  </article>
</template>
