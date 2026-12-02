/** Never render rounded JSON money as an exact platform balance or revenue. */
export function validatePlatformNumbers<T>(value: T): T {
  function inspect(candidate: unknown): void {
    if (typeof candidate === 'number' && (!Number.isSafeInteger(candidate) || candidate < 0))
      throw new Error('PLATFORM_NUMERIC_PRECISION');
    if (Array.isArray(candidate)) candidate.forEach(inspect);
    else if (candidate !== null && typeof candidate === 'object') Object.values(candidate).forEach(inspect);
  }
  inspect(value);
  return value;
}
