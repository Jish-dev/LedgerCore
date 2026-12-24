import {
  fromMinorUnits,
  isBalancedLines,
  percentMinor,
  sumMinor,
  toMinorUnits,
} from '../src/utils/money';

describe('Monetary Integer Minor-Unit Arithmetic', () => {
  test('converts decimal strings to integer minor units without floating point drift', () => {
    expect(toMinorUnits('19.99', 2)).toBe(1999);
    expect(toMinorUnits('0.10', 2)).toBe(10);
    expect(toMinorUnits('1,234.56', 2)).toBe(123456);
    expect(toMinorUnits('-45.5', 2)).toBe(-4550);
    expect(() => toMinorUnits('12.345', 2)).toThrow();
  });

  test('formats minor units cleanly', () => {
    expect(fromMinorUnits(1999, 2)).toBe('19.99');
    expect(fromMinorUnits(-50, 2)).toBe('-0.50');
    expect(fromMinorUnits(0, 2)).toBe('0.00');
  });

  test('computes percentage with half-up integer rounding', () => {
    expect(percentMinor(10000, 18)).toBe(1800);
    expect(percentMinor(3333, 10)).toBe(333);
    expect(percentMinor(3335, 10)).toBe(334);
  });

  test('validates balanced journal lines', () => {
    expect(
      isBalancedLines([
        { debitMinor: 5000, creditMinor: 0 },
        { debitMinor: 0, creditMinor: 3000 },
        { debitMinor: 0, creditMinor: 2000 },
      ])
    ).toEqual({ balanced: true, totalDebitMinor: 5000, totalCreditMinor: 5000 });

    expect(
      isBalancedLines([
        { debitMinor: 5000, creditMinor: 0 },
        { debitMinor: 0, creditMinor: 4999 },
      ]).balanced
    ).toBe(false);

    expect(sumMinor([100, 200, 300])).toBe(600);
  });
});

