import { ParamMap } from '@angular/router';
export const centralStatuses = [
  ['', 'Tous les états'], ['PENDING_PAYMENT', 'Groupage · en attente'],
  ['PENDING_PAYMENT_INTEGRATION', 'Directe · en attente'], ['CONFIRMED', 'Groupage · confirmée'],
  ['PAYMENT_CONFIRMED', 'Directe · confirmée'], ['PREPARING', 'En préparation'],
  ['READY_FOR_PICKUP', 'Prête au retrait'], ['READY_FOR_DISPATCH', 'Prête à expédier'],
  ['DISPATCHED', 'Expédiée'], ['PICKED_UP', 'Retirée'], ['DELIVERED', 'Livrée'],
  ['COMPLETED', 'Terminée'], ['EXPIRED', 'Expirée'], ['CANCELLED', 'Annulée'],
  ['REFUND_PENDING', 'Remboursement à traiter'], ['REFUNDED', 'Remboursement externe déclaré'],
] as const;
export function centralReturnQuery(params: ParamMap) {
  const page = Number(params.get('page'));
  return {
    origin: 'central',
    type: ['DIRECT', 'GROUPING'].includes(params.get('type') ?? '') ? params.get('type') : null,
    status: centralStatuses.some(([value]) => value === params.get('status')) ? params.get('status') : null,
    fulfillment: ['NOT_READY', 'PREPARING', 'READY_FOR_PICKUP', 'READY_FOR_DISPATCH', 'DISPATCHED', 'PICKED_UP', 'DELIVERED', 'CANCELLED'].includes(params.get('fulfillment') ?? '') ? params.get('fulfillment') : null,
    page: Number.isInteger(page) && page > 0 && page <= 10000 ? page : null,
    q: params.get('q')?.slice(0, 160) || null,
    campaignId: /^[0-9a-f-]{36}$/i.test(params.get('campaignId') ?? '') ? params.get('campaignId') : null,
    from: /^\d{4}-\d{2}-\d{2}$/.test(params.get('from') ?? '') ? params.get('from') : null,
    to: /^\d{4}-\d{2}-\d{2}$/.test(params.get('to') ?? '') ? params.get('to') : null,
  };
}
export function centralCommercialLabel(value?: string) {
  if (value === 'CONFIRMED' || value === 'PAYMENT_CONFIRMED') return 'Commande confirmée';
  return centralStatuses.find(([status]) => status === value)?.[1] ?? 'État non renseigné';
}
export function centralPaymentLabel(value?: string | null, shipping = false) {
  switch (value) {
    case 'SETTLED': return shipping ? 'Transport réglé' : 'Paiement confirmé';
    case 'PENDING': return shipping ? 'Transport à régler' : 'En attente de paiement';
    case 'REVIEW_REQUIRED': return shipping ? 'Transport à vérifier' : 'Paiement à vérifier';
    case 'TERMINAL_UNPAID': return shipping ? 'Transport non réglé' : 'Paiement non réglé';
    default: return 'Paiement non renseigné';
  }
}
export function centralPaymentTone(value?: string | null): 'positive' | 'warning' | 'danger' | 'neutral' {
  return value === 'SETTLED' ? 'positive' : value === 'REVIEW_REQUIRED' ? 'danger' : value === 'PENDING' ? 'warning' : 'neutral';
}
export function centralFulfillmentLabel(value?: string) {
  return ({ NOT_READY: 'Remise non ouverte', PREPARING: 'En préparation', READY_FOR_PICKUP: 'Prête au retrait',
    READY_FOR_DISPATCH: 'Prête à expédier', DISPATCHED: 'Expédiée', PICKED_UP: 'Retirée', DELIVERED: 'Livrée', CANCELLED: 'Remise annulée' } as Record<string, string>)[value ?? ''] ?? 'Remise non renseignée';
}
