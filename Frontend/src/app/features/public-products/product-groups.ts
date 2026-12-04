/** Names and variant IDs are not product identities. Keep every commercial offer. */
export function productGroups<T>(offers: T[], productId: (offer: T) => string | undefined,
  offerId: (offer: T) => string | undefined): { id: string; offers: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const offer of offers) {
    const id = productId(offer) || (offerId(offer) ? `offer:${offerId(offer)}` : '');
    if (!id) continue;
    const entries = groups.get(id) ?? [];
    entries.push(offer);
    groups.set(id, entries);
  }
  return Array.from(groups, ([id, offers]) => ({ id, offers }));
}
