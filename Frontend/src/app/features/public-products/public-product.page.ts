import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GroupiaApi } from '../../api/groupia-api';
import { PublicGroupingView, PublicOfferView } from '../../api/generated/models';
import { apiMessage } from '../../core/http/api-error';
import { money } from '../../shared/utils/display';
import { Button } from '../../shared/ui/button';
import { Icon } from '../../shared/ui/icon';
import { CartStore } from '../checkout/cart.store';
import { PublicShell } from '../checkout/public-shell';
import { DirectCartStore } from '../direct-sales/direct-cart.store';
import { DirectSalesApi } from '../direct-sales/direct-sales.api';
import { publicShippingMessage } from '../public-groupage/public-order-info';
import { productGroups } from './product-groups';

interface SaleOption {
  id: string; name: string; description: string; label: string;
  attributes: Record<string, string>; amount: number; currency: string;
  available: boolean; stock: number; images: string[]; groupingOffer?: PublicOfferView;
}

@Component({
  selector: 'g-public-product-page',
  imports: [RouterLink, PublicShell, Button, Icon],
  templateUrl: './public-product.page.html',
  styleUrl: './public-product.page.scss',
})
export class PublicProductPage {
  private readonly route = inject(ActivatedRoute);
  private readonly directApi = inject(DirectSalesApi);
  private readonly api = inject(GroupiaApi);
  private readonly directCart = inject(DirectCartStore);
  private readonly cart = inject(CartStore);
  private readonly window = inject(DOCUMENT).defaultView;
  readonly direct = this.route.snapshot.data['mode'] === 'DIRECT';
  readonly identifier = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly options = signal<SaleOption[]>([]);
  readonly group = signal<PublicGroupingView | null>(null);
  readonly choices = signal<Record<string, string>>({});
  readonly offerChoice = signal('');
  readonly quantity = signal(1);
  readonly imageIndex = signal(0);
  readonly notice = signal('');
  readonly money = money;
  readonly keys = computed(() => [...new Set(this.options().flatMap(o => Object.keys(o.attributes)))].sort());
  readonly matches = computed(() => this.options().filter(o => this.keys().every(key =>
    Object.hasOwn(this.choices(), key) && (o.attributes[key] ?? '') === this.choices()[key])));
  readonly selected = computed(() => this.matches().length === 1 ? this.matches()[0] :
    this.matches().find(o => o.id === this.offerChoice()));
  readonly product = computed(() => this.selected() ?? this.options()[0]);
  readonly images = computed(() => this.product()?.images ?? []);
  readonly available = computed(() => this.selected() ? this.remaining(this.selected()!) : 0);
  readonly total = computed(() => {
    const total = (this.selected()?.amount ?? 0) * this.quantity();
    return this.selected() && Number.isSafeInteger(total) ? total : null;
  });
  readonly minimum = computed(() => Math.min(...this.options().map(o => o.amount)));
  readonly canAdd = computed(() => !!this.selected() && this.quantity() > 0 &&
    this.quantity() <= this.available() && this.total() !== null && !this.loading() && !this.error());
  readonly catalogueLink = computed(() => this.direct ? ['/v', this.identifier()] : ['/public/groupages', this.identifier()]);
  readonly cartLink = computed(() => [...this.catalogueLink(), this.direct ? 'panier' : 'cart']);
  readonly count = computed(() => this.direct ? this.directCart.count() : this.cart.count());
  readonly shipping = computed(() => this.group() ? publicShippingMessage(this.group()!) :
    'Les frais et les zones de livraison seront vérifiés avant la confirmation.');
  private sequence = 0;

  constructor() {
    const sub = this.route.paramMap.subscribe(params => {
      this.identifier.set(params.get('publicIdentifier') ?? '');
      if (this.direct) this.directCart.forShop(this.identifier());
      else this.cart.select(this.identifier());
      this.choices.set({}); this.offerChoice.set(''); this.quantity.set(1); this.notice.set('');
      void this.load();
    });
    const focus = () => void this.load();
    this.window?.addEventListener('focus', focus);
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe(); this.sequence++; this.window?.removeEventListener('focus', focus);
    });
  }

  values(key: string): string[] { return [...new Set(this.options().map(o => o.attributes[key] ?? ''))]; }

  enabled(key: string, value: string): boolean {
    const previous = this.keys().slice(0, this.keys().indexOf(key));
    return this.options().some(o => this.remaining(o) > 0 && (o.attributes[key] ?? '') === value &&
      previous.every(k => Object.hasOwn(this.choices(), k) && (o.attributes[k] ?? '') === this.choices()[k]));
  }

  choose(key: string, value: string) {
    if (!this.enabled(key, value)) return;
    const previous = this.keys().slice(0, this.keys().indexOf(key));
    this.choices.set({ ...Object.fromEntries(previous.filter(k => Object.hasOwn(this.choices(), k))
      .map(k => [k, this.choices()[k]])), [key]: value });
    this.offerChoice.set(''); this.quantity.set(1); this.imageIndex.set(0); this.notice.set('');
  }

  chooseOffer(id: string) {
    if (!this.matches().some(o => o.id === id && this.remaining(o) > 0)) return;
    this.offerChoice.set(id); this.quantity.set(1); this.imageIndex.set(0); this.notice.set('');
  }

  remaining(option: SaleOption): number {
    if (!option.available) return 0;
    const selected = this.direct ? this.directCart.items().find(i => i.offerId === option.id)?.quantity :
      this.cart.items().find(i => i.offer.offerId === option.id)?.quantity;
    return Math.max(0, option.stock - (selected ?? 0));
  }

  adjustQuantity(delta: number) {
    const next = this.quantity() + delta;
    if (Number.isSafeInteger(next) && next >= 1 && next <= this.available()) this.quantity.set(next);
  }

  add() {
    const option = this.selected();
    if (!option || !this.canAdd()) return;
    const added = this.direct ? this.directCart.add(this.identifier(), option.id, this.quantity()) :
      !!this.group() && !!option.groupingOffer && this.cart.add(this.group()!, option.groupingOffer, this.quantity());
    this.notice.set(added ? 'Article ajouté au panier.' : 'La limite du panier est atteinte. Vérifiez votre sélection.');
    if (added) this.quantity.set(1);
  }

  async load() {
    const seq = ++this.sequence;
    this.loading.set(true); this.error.set(''); this.options.set([]); this.group.set(null);
    const productId = this.route.snapshot.paramMap.get('productId');
    try {
      let options: SaleOption[];
      if (this.direct) {
        const store = await this.directApi.publicStore(this.identifier());
        if (seq !== this.sequence) return;
        options = (productGroups(store.offers, o => o.productId, o => o.id)
          .find(p => p.id === productId)?.offers ?? []).map(o => ({
            id: o.id, name: o.productName, description: o.description ?? '', label: '', attributes: o.attributes,
            amount: o.priceXof, currency: 'XOF', available: o.published && o.usable,
            stock: o.stockAvailable == null ? 100 : Math.max(0, Math.min(100, o.stockAvailable)),
            images: o.images?.length ? o.images.map(image => image.displayUrl || image.thumbnailUrl || '').filter(Boolean) : o.imageUrl ? [o.imageUrl] : [],
          }));
      } else {
        const group = await this.api.publicGrouping(this.identifier());
        if (seq !== this.sequence) return;
        this.group.set(group); this.cart.reconcile(group);
        options = (productGroups(group.offers ?? [], o => o.productId, o => o.offerId)
          .find(p => p.id === productId)?.offers ?? []).map(o => ({
            id: o.offerId!, name: o.catalog?.productName ?? o.commercialLabel ?? 'Produit',
            description: o.catalog?.productDescription ?? '', label: o.commercialLabel ?? '',
            attributes: o.catalog?.attributes ?? {}, amount: o.unitPrice!, currency: o.currency ?? group.currency ?? 'XOF',
            available: !!group.orderable && !!o.active && !!o.catalog?.usable && Number.isSafeInteger(o.priceRevision),
            stock: 1000000, images: (o.images ?? []).map(i => i.displayUrl || i.thumbnailUrl || '').filter(Boolean),
            groupingOffer: o,
          }));
      }
      this.options.set(options.filter(o => Number.isSafeInteger(o.amount) && o.amount >= 0 && Number.isSafeInteger(o.stock)));
      if (!this.options().length) this.error.set('Ce produit n’est plus disponible dans cette sélection.');
    } catch (error) {
      if (seq === this.sequence) this.error.set(apiMessage(error));
    } finally { if (seq === this.sequence) this.loading.set(false); }
  }
}
