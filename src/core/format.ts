const currencySymbols = new Map<string, string>();

export function currencySymbol(currency: string): string {
  const cached = currencySymbols.get(currency);
  if (cached) return cached;
  let symbol = currency;
  try {
    symbol =
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
      })
        .formatToParts(0)
        .find((part) => part.type === 'currency')?.value ?? currency;
  } catch {
    symbol = currency;
  }
  currencySymbols.set(currency, symbol);
  return symbol;
}

function trimZeros(value: string): string {
  return value.includes('.') ? value.replace(/\.?0+$/, '') : value;
}

export function formatMoneyCompact(value: number, currency: string): string {
  const sign = value < 0 ? '−' : '';
  const absolute = Math.abs(value);
  const symbol = currencySymbol(currency);
  const body =
    absolute >= 1_000_000_000
      ? `${trimZeros((absolute / 1_000_000_000).toFixed(2))}bn`
      : absolute >= 1_000_000
        ? `${trimZeros((absolute / 1_000_000).toFixed(1))}m`
        : absolute >= 1_000
          ? `${trimZeros((absolute / 1_000).toFixed(1))}k`
          : trimZeros(absolute.toFixed(2));
  return `${sign}${symbol}${body}`;
}

export function formatMillions(amount: number, currency: string): string {
  const sign = amount < 0 ? '−' : '';
  const symbol = currencySymbol(currency);
  const digits = Number.isInteger(amount) ? 0 : 1;
  const formatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: 1,
  });
  return `${sign}${symbol}${formatted}m`;
}

const CURRENCY_NAMES_ZH: Record<string, string> = {
  USD: '美元',
  EUR: '欧元',
  GBP: '英镑',
  JPY: '日元',
  AUD: '澳元',
  ZAR: '南非兰特',
  CNY: '人民币',
  HKD: '港元',
};

export function formatMillionUnit(currency: string, locale: Locale = 'en'): string {
  if (locale === 'zh-CN') return `百万${CURRENCY_NAMES_ZH[currency] ?? currency}`;
  return `${currency} million`;
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatMetricValue(
  value: number,
  unit: 'currency' | 'percent',
  currency: string | null,
): string {
  if (unit === 'percent') return formatPercent(value);
  return formatMoneyCompact(value, currency ?? 'USD');
}

export function formatDateShort(iso: string, locale: Locale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

export function formatMonthYear(iso: string, locale: Locale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

export function shortHash(hash: string): string {
  return hash.slice(0, 8);
}

export function humanizeEnum(value: string, locale: Locale = 'en'): string {
  const key = `enum.${value}` as MessageKey;
  const label = translate(locale, key);
  return label === key ? value.replaceAll('_', ' ').toLowerCase() : label;
}
import { translate, type MessageKey } from '../i18n/messages';
import type { Locale } from './types';
