export interface OptionDimension {
  key: string;
  values: string[];
  draft: string;
}
export interface VariantCombination {
  key: string;
  options: { key: string; value: string }[];
  label: string;
}
export function normalizeOption(value: string): string {
  return value.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
}
/** UI identity only: the authoritative canonical key and persistent IDs belong to the server. */
export function combinationKey(options: VariantCombination['options']): string {
  return JSON.stringify(options.map(o => [normalizeOption(o.key), normalizeOption(o.value)])
    .sort(([a], [b]) => a.localeCompare(b)));
}
export function generateCombinations(dimensions: OptionDimension[]): {
  items: VariantCombination[]; error: string;
} {
  if (!dimensions.length) return { items: [], error: '' };
  if (new Set(dimensions.map(d => normalizeOption(d.key))).size !== dimensions.length)
    return { items: [], error: 'Chaque type d’option ne peut être utilisé qu’une fois.' };
  let count = 1;
  for (const dimension of dimensions) {
    if (!dimension.values.length || dimension.draft.trim())
      return { items: [], error: 'Ajoutez les valeurs de chaque option avant de continuer.' };
    const values = dimension.values.map(normalizeOption);
    if (values.some(v => !v || v.length > 120 || [...v].some(char => {
      const code = char.charCodeAt(0);
      return code < 32 || (code >= 127 && code <= 159);
    })) || new Set(values).size !== values.length)
      return { items: [], error: 'Les valeurs doivent être distinctes et contenir au plus 120 caractères.' };
    count *= values.length;
    if (count > 100) return { items: [], error: 'Limite de 100 combinaisons. Réduisez le nombre de valeurs.' };
  }
  let combinations: VariantCombination['options'][] = [[]];
  for (const dimension of dimensions) {
    combinations = combinations.flatMap(options => dimension.values.map(value =>
      [...options, { key: dimension.key, value }],
    ));
  }
  return { items: combinations.map(options => ({
    key: combinationKey(options), options, label: options.map(o => o.value).join(' / '),
  })), error: '' };
}
