export function formatMoney(minor: number, currency = 'USD', precision = 2): string {
  const safe = Number.isFinite(minor) ? minor : 0;
  const scale = 10 ** precision;
  const value = safe / scale;
  try {
    const locale = currency === 'INR' ? 'en-IN' : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(precision)}`;
  }
}

export function parseDecimalToMinor(input: string, precision = 2): number {
  const cleaned = input.trim().replace(/,/g, '');
  if (!cleaned) return 0;
  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) {
    throw new Error(`Invalid amount "${input}"`);
  }
  const sign = match[1] === '-' ? -1 : 1;
  const whole = match[2];
  const frac = match[3] || '';
  if (frac.length > precision && !/^0+$/.test(frac.slice(precision))) {
    throw new Error(`Amount "${input}" cannot exceed ${precision} decimal places`);
  }
  const padded = frac.slice(0, precision).padEnd(precision, '0');
  return sign * (Number(whole) * 10 ** precision + Number(padded || '0'));
}

export function minorToInputString(minor: number, precision = 2): string {
  if (!minor) return '';
  const scale = 10 ** precision;
  return (minor / scale).toFixed(precision);
}

export function formatDate(iso?: string | Date): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 10);
}

