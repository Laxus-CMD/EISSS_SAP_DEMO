import type { Centavos } from '@/types/erp';

const money = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatPeso = (value: Centavos) => `₱${money.format(value / 100)}`;

export function formatPesoCompact(value: Centavos): string {
  const pesos = value / 100;
  if (pesos >= 1_000_000) return `₱${(pesos / 1_000_000).toFixed(1)}M`;
  if (pesos >= 1_000) return `₱${(pesos / 1_000).toFixed(1)}K`;
  return `₱${pesos.toFixed(0)}`;
}

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');
