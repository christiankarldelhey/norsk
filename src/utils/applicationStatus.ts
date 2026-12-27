import type { ListingApplicationStatus, ListingApplicationStatusFilter } from '@/types/norsk';

export const APPLICATION_STATUS_OPTIONS: Array<{
  value: ListingApplicationStatus;
  label: string;
}> = [
  { value: 'none', label: 'Sin estado' },
  { value: 'applied', label: 'Aplicado' },
  { value: 'in_progress', label: 'En progreso' },
  { value: 'rejected', label: 'Rechazado' },
];

export const APPLICATION_STATUS_VISUALS: Record<ListingApplicationStatus, {
  borderColor: string;
  haloColor: string;
  dotClass: string;
  selectClass: string;
  badgeClass: string;
}> = {
  none: {
    borderColor: '#ffffff',
    haloColor: 'rgba(255, 255, 255, 0.58)',
    dotClass: 'border border-slate-300 bg-white',
    selectClass: 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
    badgeClass: 'border-slate-200 bg-white text-slate-600',
  },
  applied: {
    borderColor: '#facc15',
    haloColor: 'rgba(250, 204, 21, 0.42)',
    dotClass: 'bg-yellow-400',
    selectClass: 'border-yellow-300 bg-yellow-50 text-yellow-800 hover:border-yellow-400',
    badgeClass: 'border-yellow-300 bg-yellow-50 text-yellow-800',
  },
  in_progress: {
    borderColor: '#22c55e',
    haloColor: 'rgba(34, 197, 94, 0.42)',
    dotClass: 'bg-emerald-500',
    selectClass: 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-400',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  rejected: {
    borderColor: '#94a3b8',
    haloColor: 'rgba(100, 116, 139, 0.46)',
    dotClass: 'bg-slate-400',
    selectClass: 'border-slate-300 bg-slate-100 text-slate-600 hover:border-slate-400',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-600',
  },
};

export const APPLICATION_STATUS_LIST_PRIORITIES: Record<ListingApplicationStatus, number> = {
  in_progress: 0,
  applied: 1,
  none: 2,
  rejected: 2,
};

export const APPLICATION_STATUS_FILTER_OPTIONS: Array<{
  value: ListingApplicationStatusFilter;
  label: string;
  description: string;
}> = [
  { value: 'all', label: 'Todos', description: 'Todos los estados visibles' },
  { value: 'active', label: 'Activos', description: 'Aplicado y en progreso' },
  { value: 'rejected', label: 'Rechazados', description: 'Solo rechazados' },
];

export const matchesApplicationStatusFilter = (
  status: ListingApplicationStatus,
  filter: ListingApplicationStatusFilter
): boolean => {
  if (filter === 'all') return true;
  if (filter === 'active') return status === 'applied' || status === 'in_progress';
  return status === 'rejected';
};
