import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const rwfFormatter = new Intl.NumberFormat('en-RW', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatCurrency(amount: number | string) {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '0';
  return rwfFormatter.format(num);
}

export function formatCurrencyInput(value: string) {
  if (!value) return '';
  const numericValue = value.replace(/[^0-9.]/g, '');
  const parts = numericValue.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (parts.length > 2) return parts[0] + '.' + parts[1];
  return parts.join('.');
}

export function parseCurrencyInput(value: string) {
  return value.replace(/,/g, '');
}

export function toDate(timestamp: any): Date {
  if (!timestamp) return new Date();
  if (typeof timestamp.toDate === 'function') return timestamp.toDate();
  if (timestamp.seconds !== undefined) return new Date(timestamp.seconds * 1000);
  return new Date(timestamp);
}

export function toMillis(timestamp: any): number {
  if (!timestamp) return Date.now();
  if (typeof timestamp.toMillis === 'function') return timestamp.toMillis();
  if (timestamp.seconds !== undefined) return timestamp.seconds * 1000;
  return new Date(timestamp).getTime();
}
