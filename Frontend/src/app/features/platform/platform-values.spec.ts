import { validatePlatformNumbers } from './platform-values';

describe('Platform numeric evidence', () => {
  it('refuses revenue already rounded by JSON parsing instead of presenting it as exact', () => {
    const response = JSON.parse('{"months":[{"verifiedGrossRevenueXof":9007199254740993}]}');
    expect(() => validatePlatformNumbers(response)).toThrow('PLATFORM_NUMERIC_PRECISION');
  });
  it('preserves unavailable metrics and exact zero values', () => {
    const response = { verifiedGrossRevenueXof: 0, mrrXof: null, netRevenueXof: null, verifiedPayments: 0 };
    expect(validatePlatformNumbers(response)).toEqual(response);
  });
});
