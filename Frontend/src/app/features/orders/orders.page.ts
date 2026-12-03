import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { CentralOrderItem } from '../../api/generated/models';
import { CentralOrdersStore } from './central-orders.store';
import { centralCommercialLabel, centralFulfillmentLabel, centralPaymentLabel, centralPaymentTone, centralReturnQuery, centralStatuses } from './central-order-labels';
import { SearchInput } from '../../shared/forms/search-input';
import { Select } from '../../shared/forms/select';
import { Button } from '../../shared/ui/button';
import { Badge } from '../../shared/ui/badge';
import { OrderProductPreview } from '../../shared/ui/order-product-preview';
import { Skeleton } from '../../shared/feedback/skeleton';
import { money } from '../../shared/utils/display';
@Component({
  selector: 'g-orders-page',
  providers: [CentralOrdersStore],
  imports: [RouterLink, SearchInput, Select, Button, Badge, OrderProductPreview, Skeleton],
  templateUrl: './orders.page.html', styleUrl: './orders.page.scss',
})
export class OrdersPage {
  readonly store = inject(CentralOrdersStore);
  readonly context = inject(BoutiqueContextService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly filters = computed(() => centralReturnQuery(this.params()));
  readonly search = signal('');
  readonly statuses = centralStatuses;
  readonly commercial = centralCommercialLabel;
  readonly fulfillment = centralFulfillmentLabel;
  readonly payment = centralPaymentLabel;
  readonly paymentTone = centralPaymentTone;
  readonly money = money;
  private timer?: ReturnType<typeof setTimeout>;
  private owner: string | null = null;
  constructor() {
    inject(DestroyRef).onDestroy(() => { clearTimeout(this.timer); this.store.clear(); });
    effect(() => {
      const organizationId = this.context.selectedId(), filters = this.filters();
      this.auth.generation();
      untracked(() => {
        clearTimeout(this.timer); this.store.clear();
        this.search.set(filters.q ?? '');
        if (this.owner && organizationId && this.owner !== organizationId) {
          this.owner = organizationId; this.search.set('');
          if (this.route.snapshot.queryParamMap.keys.length) { void this.router.navigate([], { relativeTo: this.route, queryParams: {} }); return; }
        }
        this.owner = organizationId;
        if (organizationId) this.reload();
      });
    });
  }
  reload() {
    const organizationId = this.context.selectedId(), f = this.filters();
    if (organizationId) void this.store.load({ organizationId, size: 20, page: f.page ?? 0,
      type: f.type ?? undefined, query: f.q ?? undefined, status: f.status ?? undefined,
      fulfillment: f.fulfillment ?? undefined, campaignId: f.campaignId ?? undefined,
      from: f.from ?? undefined, to: f.to ?? undefined });
  }
  find(value: string) {
    this.search.set(value.slice(0, 160)); clearTimeout(this.timer); this.store.clear(true);
    this.timer = setTimeout(() => {
      const q = this.search().trim() || null;
      if (q === this.filters().q && !this.filters().page) this.reload();
      else this.change({ q, page: null });
    }, 250);
  }
  change(values: Record<string, string | number | null>) {
    clearTimeout(this.timer);
    if (Object.entries(values).every(([key, value]) => (this.filters() as Record<string, unknown>)[key] === value)) { this.search.set(this.filters().q ?? ''); this.reload(); return; }
    void this.router.navigate([], { relativeTo: this.route, queryParams: { ...this.filters(), ...values } });
  }
  reset() { clearTimeout(this.timer); this.search.set(''); if (!this.route.snapshot.queryParamMap.keys.length) this.reload(); else void this.router.navigate([], { relativeTo: this.route, queryParams: {} }); }
  link(row: CentralOrderItem) { return [row.type === 'DIRECT' ? '/app/vente-directe/commandes' : '/app/orders', row.id!]; }
  initials(name?: string) { return (name ?? '').trim().split(/\s+/).slice(0, 2).map(value => Array.from(value)[0] ?? '').join('').toUpperCase() || '—'; }
  date(value?: string) { return value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Africa/Dakar' }).format(new Date(value)) : 'Date indisponible'; }
  scope(value?: string) { return value === 'TOTAL' ? 'Total accepté' : value === 'INITIAL' ? 'Montant initial' : 'Hors livraison'; }
}
