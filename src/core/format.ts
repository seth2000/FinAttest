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

export function formatDateShort(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

export function formatMonthYear(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

export function shortHash(hash: string): string {
  return hash.slice(0, 8);
}

export function humanizeEnum(value: string): string {
  const labels: Record<string, string> = {
    IFRS: 'IFRS',
    USGAAP: 'US GAAP',
    JGAAP: 'J-GAAP',
    IAS1: 'IAS 1',
    IFRS18: 'IFRS 18',
    US_GAAP: 'US GAAP',
    J_GAAP: 'J-GAAP',
    BY_NATURE: 'By nature',
    BY_FUNCTION: 'By function',
    GROSS_PRINCIPAL: 'Gross · principal',
    NET_AGENT: 'Net · agent',
    IFRS16: 'IFRS 16',
    ASC842: 'ASC 842',
    OTHER: 'Other lease rules',
    CORPORATE: 'Corporate',
    MINING: 'Mining',
    BANK: 'Bank',
    STRUCTURED_XBRL: 'Structured XBRL',
    DIGITAL_PDF: 'Digital PDF',
    HTML: 'HTML',
    ANNUAL_REPORT: 'Annual report',
    FORM_20F: 'Form 20-F',
    EXCHANGE_RELEASE: 'Exchange filing copy',
    ANNUAL_REPORT_REVISION: 'Revised comparatives',
    PRELIMINARY_RELEASE: 'Preliminary release',
  };
  return labels[value] ?? value.replaceAll('_', ' ').toLowerCase();
}
