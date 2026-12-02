import { describe, expect, it } from 'vitest';
import { combinationKey, generateCombinations } from './variant-combinations';

describe('catalogue combinations', () => {
  it('builds the Cartesian product with stable identity across order and canonical spelling', () => {
    const result = generateCombinations([
      { key: 'color', values: ['Noir', 'Beige'], draft: '' },
      { key: 'size', values: ['S', 'M'], draft: '' },
    ]);
    expect(result.items.map(i => i.label)).toEqual(['Noir / S', 'Noir / M', 'Beige / S', 'Beige / M']);
    expect(result.items[1].key).toBe(combinationKey([{ key: 'SIZE', value: ' Ｍ ' }, { key: 'color', value: 'noir' }]));
  });
  it('refuses overflow before creating a large array, duplicate values and incomplete entries', () => {
    expect(generateCombinations([
      { key: 'color', values: Array.from({ length: 11 }, (_, i) => String(i)), draft: '' },
      { key: 'size', values: Array.from({ length: 10 }, (_, i) => String(i)), draft: '' },
    ])).toEqual({ items: [], error: expect.stringContaining('100') });
    expect(generateCombinations([{ key: 'size', values: ['M', 'Ｍ'], draft: '' }]).error).toBeTruthy();
    expect(generateCombinations([{ key: 'color', values: ['Noir'], draft: 'Beige' }]).error).toBeTruthy();
    expect(generateCombinations([{ key: 'color', values: [], draft: '' }]).error).toBeTruthy();
  });
  it('leaves the server default variant intact for a simple product', () => {
    expect(generateCombinations([])).toEqual({ items: [], error: '' });
  });
});
