import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ProductView } from '../../api/generated/models';
import { GroupiaApi } from '../../api/groupia-api';
import { AuthService } from '../../core/auth/auth.service';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { apiMessage } from '../../core/http/api-error';
import { Button } from '../../shared/ui/button';
import { Icon } from '../../shared/ui/icon';
import { money, variantLabel } from '../../shared/utils/display';
import { DirectOffer, DirectSalesApi, DirectStorefront } from './direct-sales.api';
import { DeliverySettings } from './delivery-settings';
import { DirectBatchPublisher } from './direct-batch-publisher';
import { productGroups } from '../public-products/product-groups';

@Component({
  selector: 'g-direct-sales-page',
  imports: [FormsModule, RouterLink, Button, Icon, DirectBatchPublisher, DeliverySettings],
  templateUrl: './direct-sales.page.html',
  styleUrl: './direct-sales.page.scss',
})
export class DirectSalesPage {
  private readonly api = inject(DirectSalesApi);
  private readonly productsApi = inject(GroupiaApi);
  private readonly auth = inject(AuthService);
  readonly context = inject(BoutiqueContextService);
  private readonly browser = inject(DOCUMENT).defaultView;

  readonly store = signal<DirectStorefront | null>(null);
  readonly products = signal<ProductView[]>([]);
  stockInputs: Record<string, string> = {};
  stockModes: Record<string, 'LIMITED' | 'UNLIMITED'> = {};
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly offerQuery = signal('');
  readonly offerStatus = signal('ALL');
  readonly archiveTarget = signal<DirectOffer | null>(null);
  readonly adding = signal(false);
  readonly deliveryOpen = signal(false);
  catalogQuery = '';
  readonly offerGroups = computed(() => {
    const query = this.offerQuery().trim().toLocaleLowerCase('fr');
    const status = this.offerStatus();
    const offers = (this.store()?.offers ?? []).filter(offer =>
      (status === 'ALL' || (status === 'SOLD_OUT' ? offer.stockAvailable === 0 : this.publicationStatus(offer) === status))
      && (!query || [offer.productName, ...Object.values(offer.attributes)].join(' ').toLocaleLowerCase('fr').includes(query)));
    return productGroups(offers, offer => offer.productId, offer => offer.id);
  });
  readonly money = money;
  readonly variantLabel = variantLabel;
  readonly publishedCount = computed(() => this.store()?.offers.filter((o) => o.published && o.usable).length ?? 0);
  readonly variants = computed(() => this.products()
    .filter((p) => p.status === 'ACTIVE')
    .flatMap((p) => (p.variants ?? [])
      .filter((v) => v.active && v.id)
      .map((v) => ({
        id: v.id!,
        label: (p.name ?? 'Produit') + ' · ' + variantLabel(v.attributes),
      }))));
  name = '';
  selectedVariant = '';
  priceXof: number | null = null;
  readonly prices = signal<Record<string, number>>({});
  private request = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => { ++this.request; });
    effect(() => {
      const id = this.context.selectedId();
      this.auth.generation();
      untracked(() => {
        this.store.set(null);
        this.products.set([]);
        this.stockInputs = {};
        this.stockModes = {};
        this.archiveTarget.set(null);
        this.adding.set(false); this.deliveryOpen.set(false);
        this.offerQuery.set(''); this.offerStatus.set('ALL'); this.catalogQuery = '';
        this.name = '';
        this.selectedVariant = '';
        this.priceXof = null;
        this.busy.set(false);
        this.error.set('');
        this.notice.set('');
        const seq = ++this.request;
        if (id) void this.load(id, seq);
        else this.loading.set(false);
      });
    });
  }

  private current(id: string, seq: number, generation: number) {
    return seq === this.request && id === this.context.selectedId()
      && generation === this.auth.generation();
  }

  setStore(next: DirectStorefront) {
    this.store.set(next);
    this.stockInputs = Object.fromEntries(next.offers.map(o => [o.id, o.stockAvailable == null ? '' : String(o.stockAvailable)]));
    this.stockModes = Object.fromEntries(next.offers.map(o => [o.id, o.stockAvailable == null ? 'UNLIMITED' : 'LIMITED']));
    this.name = next.displayName ?? this.context.selected()?.name ?? '';
    this.prices.set(Object.fromEntries(next.offers.map((offer) => [offer.id, offer.priceXof])));
  }
  acceptBatch(next: DirectStorefront) {
    this.setStore(next);
    this.adding.set(false);
    this.notice.set('Lot enregistré. Retrouvez les offres et leur état actuel ci-dessous.');
  }
  groupPublished(offers: DirectOffer[]) { return offers.filter(offer => offer.published && offer.usable).length; }
  priceRange(offers: DirectOffer[]) {
    const prices = offers.map(offer => offer.priceXof).filter(Number.isSafeInteger);
    if (!prices.length) return 'Prix indisponible';
    const min = Math.min(...prices), max = Math.max(...prices);
    return min === max ? money(min) : `${money(min)} – ${money(max)}`;
  }

  private async load(id: string, seq: number) {
    const generation = this.auth.generation();
    this.loading.set(true);
    try {
      const store = await this.api.manager(id);
      if (!this.current(id, seq, generation)) return;
      this.setStore(store);
      await this.loadProducts(id, 0, seq, generation);
    } catch (error) {
      if (this.current(id, seq, generation)) this.error.set(apiMessage(error));
    } finally {
      if (this.current(id, seq, generation)) this.loading.set(false);
    }
  }

  async loadProducts(id: string, page: number, seq = this.request, generation = this.auth.generation()) {
    const data = await this.productsApi.searchProducts(id, page, this.catalogQuery.trim(), 'ACTIVE');
    if (!this.current(id, seq, generation)) return;
    this.products.set(data.items ?? []);
    this.page.set(page);
    this.totalPages.set(data.totalPages ?? 0);
  }

  async changePage(page: number) {
    const id = this.context.selectedId();
    if (!id || page < 0 || (page > 0 && page >= this.totalPages()) || this.busy()) return;
    const seq = this.request;
    const generation = this.auth.generation();
    this.busy.set(true);
    try {
      await this.loadProducts(id, page, seq, generation);
    } catch (error) {
      if (this.current(id, seq, generation)) this.error.set(apiMessage(error));
    } finally {
      if (this.current(id, seq, generation)) this.busy.set(false);
    }
  }

  private async mutate(action: (id: string) => Promise<DirectStorefront>, success: string) {
    const id = this.context.selectedId();
    if (!id || this.busy()) return;
    const seq = this.request, generation = this.auth.generation();
    this.error.set('');
    this.notice.set('');
    this.busy.set(true);
    try {
      const result = await action(id);
      if (!this.current(id, seq, generation)) return;
      this.setStore(result);
      this.notice.set(success);
    } catch (error) {
      if (this.current(id, seq, generation)) this.error.set(apiMessage(error));
    } finally {
      if (this.current(id, seq, generation)) this.busy.set(false);
    }
  }

  async saveStock(offer: DirectOffer) {
    const raw = this.stockInputs[offer.id]?.trim() ?? '';
    const available = this.stockModes[offer.id] === 'UNLIMITED' ? null : Number(raw);
    if (available !== null && (!/^\d+$/.test(raw) || !Number.isSafeInteger(available) || available > 1000000000)) {
      this.error.set('Saisissez une quantité entière positive ou zéro.');
      return;
    }
    if (offer.stockVersion == null) {
      this.error.set('Rechargez la boutique avant de modifier le stock.');
      return;
    }
    await this.mutate(id => this.api.stock(id, offer.id, offer.stockVersion!, available), 'Stock disponible enregistré.');
  }

  async saveName() {
    await this.mutate((id) => this.api.rename(id, this.name.trim()), 'Nom de boutique enregistré.');
  }

  async add() {
    if (!this.selectedVariant || !Number.isSafeInteger(this.priceXof) ||
      this.priceXof! < 1 || this.priceXof! > 999999999999) return;
    const variant = this.selectedVariant, price = this.priceXof!;
    await this.mutate((id) => this.api.add(id, variant, price), 'Offre ajoutée en brouillon.');
  }

  setPrice(id: string, value: string) {
    this.prices.update((previous) => ({ ...previous, [id]: Number(value) }));
  }

  async update(offer: DirectOffer, published: boolean) {
    const price = this.prices()[offer.id];
    if (!Number.isSafeInteger(price) || price < 1 || price > 999999999999) return;
    await this.mutate(
      (id) => this.api.update(id, offer.id, offer.version, price, published),
      published ? 'Offre publiée.' : 'Offre enregistrée et masquée de la boutique publique.',
    );
  }

  publicationStatus(offer: DirectOffer): string {
    return offer.publicationStatus ?? (offer.published ? 'PUBLISHED' : 'UNPUBLISHED');
  }
  publicationLabel(offer: DirectOffer): string {
    return ({ DRAFT: 'Brouillon', PUBLISHED: 'Publiée', HIDDEN: 'Masquée', ARCHIVED: 'Archivée', UNPUBLISHED: 'Non publiée' })[this.publicationStatus(offer)] ?? 'Non publiée';
  }
  async confirmArchive() {
    const offer = this.archiveTarget();
    if (!offer) return;
    const archived = !offer.archived;
    this.archiveTarget.set(null);
    await this.mutate(id => this.api.archive(id, offer.id, offer.version, archived),
      archived ? 'Offre archivée. Les commandes et réservations sont conservées.' : 'Offre restaurée, sans republication.');
  }

  publicLink() {
    const id = this.store()?.publicIdentifier;
    return id && this.browser ? this.browser.location.origin + '/v/' + id : '';
  }

  async copyLink() {
    const link = this.publicLink();
    if (!link || !this.browser?.navigator.clipboard) {
      this.error.set('Copie indisponible : utilisez le lien affiché.');
      return;
    }
    try {
      await this.browser.navigator.clipboard.writeText(link);
      this.notice.set('Lien copié.');
    } catch {
      this.error.set('Copie indisponible : sélectionnez le lien affiché.');
    }
  }
}
