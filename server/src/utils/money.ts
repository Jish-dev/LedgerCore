/**
 * Integer minor-unit monetary arithmetic utilities.
 * All financial values are persisted and computed in integer minor units (e.g., cents/paise)
 * to eliminate IEEE-754 floating-point drift.
 */

export function assertSafeMinor(value: number, fieldName = 'amount'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`Invalid monetary integer minor value for ${fieldName}: ${String(value)}`);
  }
  return value;
}

export function toMinorUnits(input: string | number, precision = 2): number {
  if (!Number.isInteger(precision) || precision < 0 || precision > 6) {
    throw new Error(`Invalid currency precision: ${precision}`);
  }

  const raw = typeof input === 'number' ? input.toFixed(precision) : String(input).trim();
  if (!raw) {
    throw new Error('Monetary value cannot be empty');
  }

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(raw.replace(/,/g, ''));
  if (!match) {
    throw new Error(`Invalid monetary format: "${raw}"`);
  }

  const sign = match[1] === '-' ? -1 : 1;
  const wholePart = match[2];
  const fracPart = match[3] || '';

  if (fracPart.length > precision) {
    const extra = fracPart.slice(precision);
    if (!/^0+$/.test(extra)) {
      throw new Error(`Value "${raw}" exceeds currency precision of ${precision} decimal places`);
    }
  }

  const paddedFrac = fracPart.slice(0, precision).padEnd(precision, '0');
  const scale = 10 ** precision;
  const minor = sign * (Number(wholePart) * scale + Number(paddedFrac || '0'));

  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Monetary value out of safe integer range: "${raw}"`);
  }

  return minor === 0 ? 0 : minor;
}

export function fromMinorUnits(minor: number, precision = 2): string {
  assertSafeMinor(minor, 'minor');
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  if (precision === 0) {
    return `${sign}${abs}`;
  }
  const scale = 10 ** precision;
  const whole = Math.floor(abs / scale);
  const frac = String(abs % scale).padStart(precision, '0');
  return `${sign}${whole}.${frac}`;
}

export function sumMinor(values: number[]): number {
  let total = 0;
  for (const val of values) {
    assertSafeMinor(val, 'sumMinor item');
    total += val;
    if (!Number.isSafeInteger(total)) {
      throw new Error('Monetary sum overflow');
    }
  }
  return total;
}

/**
 * Computes percentage of an integer minor amount using BigInt half-up rounding.
 * Example: percentMinor(10000, 18) -> 1800 (18% of 100.00 = 18.00)
 */
export function percentMinor(amountMinor: number, ratePercent: number): number {
  assertSafeMinor(amountMinor, 'amountMinor');
  const rateScaled = Math.round(ratePercent * 10000); // support up to 4 decimal % e.g. 18.255%
  const numerator = BigInt(amountMinor) * BigInt(rateScaled);
  const denominator = 1000000n; // 100 * 10000
  const half = denominator / 2n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const roundedAbs = (absNum + half) / denominator;
  const signed = numerator < 0n ? -roundedAbs : roundedAbs;
  const result = Number(signed);
  assertSafeMinor(result, 'percentMinor result');
  return result;
}

export function isBalancedLines(lines: Array<{ debitMinor: number; creditMinor: number }>): {
  balanced: boolean;
  totalDebitMinor: number;
  totalCreditMinor: number;
} {
  let totalDebitMinor = 0;
  let totalCreditMinor = 0;
  for (const line of lines) {
    assertSafeMinor(line.debitMinor, 'debitMinor');
    assertSafeMinor(line.creditMinor, 'creditMinor');
    totalDebitMinor += line.debitMinor;
    totalCreditMinor += line.creditMinor;
  }
  return {
    balanced: totalDebitMinor === totalCreditMinor && totalDebitMinor > 0,
    totalDebitMinor,
    totalCreditMinor,
  };
}

