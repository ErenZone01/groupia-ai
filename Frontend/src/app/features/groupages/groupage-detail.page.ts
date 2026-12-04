import { CompletionPanel } from './completion-panel';
import { MerchantFundsPanel } from '../settlements/merchant-funds-panel';
import { DistributionPanel } from './distribution-panel';
import { LogisticsPanel } from './logistics-panel';
import { SupplierSummaryPanel } from '../orders/supplier-summary-panel';
import { OrdersPanel } from '../orders/orders-panel';
import { toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ProductMediaSummary } from '../../api/generated/models';
import { ProductView, OfferView, CampaignLifecycleView } from '../../api/generated/models';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { GroupageStore, GroupageLine } from './groupage.store';
import { ProductPicker } from './product-picker';
import { OfferPriceEditor } from './offer-price-editor';
import { GroupageSettings } from './groupage-settings';
import { Card } from '../../shared/ui/card';
import { ProductThumbnail } from '../../shared/ui/product-thumbnail';
import { Icon } from '../../shared/ui/icon';
import { Badge } from '../../shared/ui/badge';
import { Button } from '../../shared/ui/button';
import { Tabs } from '../../shared/ui/tabs';
import { Skeleton } from '../../shared/feedback/skeleton';
import { EmptyState } from '../../shared/feedback/empty-state';
import { ToastService } from '../../shared/feedback/toast.service';
import { dateLabel, statusLabel, money, variantLabel } from '../../shared/utils/display';
import {
  optionLabel,
  transportOptions,
  pricingOptions,
  collectionOptions,
} from './groupage-labels';
@Component({
  selector: 'g-groupage-detail',
  providers: [GroupageStore],
  imports: [
    RouterLink,
    NgTemplateOutlet,
    OrdersPanel,
    SupplierSummaryPanel,
    LogisticsPanel,
    DistributionPanel,
    MerchantFundsPanel,
    CompletionPanel,
    Card,
    ProductThumbnail,
    Icon,
    Badge,
    Button,
    Tabs,
    Skeleton,
    EmptyState,
    ProductPicker,
    OfferPriceEditor,
    GroupageSettings,
  ],
  templateUrl: './groupage-detail.page.html',
  styleUrl: './groupage-detail.page.scss',
})
export class GroupageDetailPage {
  readonly store = inject(GroupageStore);
  readonly context = inject(BoutiqueContextService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly catalogError = computed(() => this.store.current()?.offers?.some((offer) => !offer.catalog)
    ? 'Certains détails du catalogue ne sont plus disponibles. Les prix du groupage restent conservés.' : '');
  // Use the campaign's batched projection, including archived products, instead of loading the whole catalog.
  readonly products = computed<ProductView[]>(() => {
    const products = new Map<string, ProductView>();
    for (const offer of this.store.current()?.offers ?? []) {
      if (!offer.productId || !offer.catalog) continue;
      const product = products.get(offer.productId) ?? {
        id: offer.productId, name: offer.catalog.productName,
        description: offer.catalog.productDescription, variants: [],
      };
      if (!product.variants!.some((variant) => variant.id === offer.productVariantId))
        product.variants!.push({ id: offer.productVariantId, sku: offer.sku,
          attributes: offer.catalog.attributes, active: offer.catalog.usable });
      products.set(offer.productId, product);
    }
    return [...products.values()];
  });
  private readonly failedImages = signal<ReadonlySet<string>>(new Set());
  readonly media = computed<Record<string, ProductMediaSummary>>(() => Object.fromEntries(
    (this.store.current()?.offers ?? []).filter((offer) => !!offer.productId)
      .map((offer) => [offer.productId!, {
        productId: offer.productId, primaryThumbnailUrl: this.thumbnail(offer) || undefined,
      }]),
  ));
  readonly showAllOffers = signal(false);
  readonly visibleOffers = computed(() => this.showAllOffers()
    ? (this.store.current()?.offers ?? [])
    : (this.store.current()?.offers ?? []).slice(0, 4));
  private readonly requestedTab = this.route.snapshot.queryParamMap.get('tab');
  readonly space = signal(this.requestedTab ? 'dossier' : 'suivi');
  readonly spaces = [{ id: 'suivi', label: 'Suivi' }, { id: 'dossier', label: 'Dossier' }];
  readonly expandedAction = signal(false);
  readonly tab = signal(
    this.requestedTab === 'overview' || this.requestedTab === 'settings'
      ? 'info'
      : ['products', 'orders', 'supplier', 'transport', 'distribution', 'finances', 'completion', 'info']
          .includes(this.requestedTab ?? '')
        ? this.requestedTab!
        : 'products',
  );
  readonly adding = signal(false);
  readonly confirmingClose = signal(false);
  readonly tabs = computed(() => {
    const status = this.store.current()?.status ?? '';
    const afterClosing = ['CLOSED', 'SUPPLIER_ORDERED', 'IN_TRANSIT', 'ARRIVED', 'DISTRIBUTING', 'COMPLETED'].includes(status);
    const afterSupplier = ['SUPPLIER_ORDERED', 'IN_TRANSIT', 'ARRIVED', 'DISTRIBUTING', 'COMPLETED'].includes(status);
    const afterArrival = ['ARRIVED', 'DISTRIBUTING', 'COMPLETED'].includes(status);
    return [
      { id: 'products', label: 'Offres', icon: 'box' },
      { id: 'orders', label: 'Commandes', icon: 'orders' },
      ...(status !== 'CANCELLED' ? [{ id: 'supplier', label: 'Fournisseur', icon: 'bag' }] : []),
      ...(afterSupplier ? [{ id: 'transport', label: 'Transport', icon: 'group' }] : []),
      ...(afterArrival ? [{ id: 'distribution', label: 'Retraits', icon: 'check' }] : []),
      ...(afterClosing ? [{ id: 'finances', label: 'Finances', icon: 'card' }] : []),
      ...(['DISTRIBUTING', 'COMPLETED'].includes(status)
        ? [{ id: 'completion', label: 'Bilan', icon: 'trend' }] : []),
      { id: 'info', label: 'Infos', icon: 'info' },
    ];
  });
  readonly journey = [
    { name: 'Offres', tab: 'products' },
    { name: 'Commandes', tab: 'orders' },
    { name: 'Fournisseur', tab: 'supplier' },
    { name: 'Transport', tab: 'transport' },
    { name: 'Retraits', tab: 'distribution' },
    { name: 'Bilan', tab: 'completion' },
  ] as const;
  readonly journeyIndex = computed(() => {
    switch (this.store.current()?.status) {
      case 'DRAFT': return 0;
      case 'OPEN': return 1;
      case 'CLOSED': return 2;
      case 'SUPPLIER_ORDERED':
      case 'IN_TRANSIT': return 3;
      case 'ARRIVED':
      case 'DISTRIBUTING': return 4;
      case 'COMPLETED': return 5;
      default: return -1;
    }
  });
  readonly currentJourney = computed(() =>
    this.journey.find((_, index) => index === this.journeyIndex())?.name ?? 'Arrêté',
  );
  readonly availableJourneyTabs = computed(() => new Set(this.tabs().map((item) => item.id)));
  readonly priorityTab = computed(() => {
    switch (this.store.current()?.status) {
      case 'OPEN': return 'orders';
      case 'CLOSED': return 'supplier';
      case 'SUPPLIER_ORDERED':
      case 'IN_TRANSIT': return 'transport';
      case 'ARRIVED':
      case 'DISTRIBUTING': return 'distribution';
      case 'COMPLETED': return 'completion';
      default: return 'products';
    }
  });
  readonly priorityLabel = computed(() => ({
    orders: 'Voir les commandes',
    supplier: 'Gérer le fournisseur',
    transport: 'Suivre le transport',
    distribution: 'Gérer les retraits',
    completion: 'Voir le bilan',
    products: 'Voir les offres',
  })[this.priorityTab()]);
  readonly editable = computed(() =>
    ['DRAFT', 'OPEN'].includes(this.store.current()?.status ?? ''),
  );
  readonly publicUrl = computed(() =>
    this.store.current()?.publicIdentifier
      ? this.document.location.origin +
        '/public/groupages/' +
        encodeURIComponent(this.store.current()!.publicIdentifier!)
      : '',
  );
  readonly published = this.route.snapshot.queryParamMap.has('published');
  readonly statusLabel = statusLabel;
  readonly displayStatusTone = computed<'positive' | 'warning' | 'info' | 'neutral'>(() => {
    const status = this.store.current()?.status;
    if (status === 'OPEN') return 'positive';
    if (status === 'DRAFT') return 'warning';
    if (['IN_TRANSIT', 'ARRIVED', 'DISTRIBUTING'].includes(status ?? '')) return 'info';
    return 'neutral';
  });
  readonly nextStepLabel = computed(() => {
    switch (this.store.current()?.status) {
      case 'DRAFT': return 'Préparez vos offres';
      case 'OPEN': return 'Partagez et suivez les commandes';
      case 'CLOSED': return 'Préparez le fournisseur';
      case 'SUPPLIER_ORDERED': return 'Préparez le transport';
      case 'IN_TRANSIT': return 'Transport en cours';
      case 'ARRIVED': return 'Organisez les retraits';
      case 'DISTRIBUTING': return 'Retraits en cours';
      case 'COMPLETED': return 'Groupage terminé';
      case 'CANCELLED': return 'Groupage annulé';
      default: return 'Suivi du groupage';
    }
  });
  readonly dakarDate = (date?: string) =>
    date && Number.isFinite(Date.parse(date))
      ? new Intl.DateTimeFormat('fr-FR', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Africa/Dakar',
        }).format(new Date(date))
      : '';

  readonly dateLabel = dateLabel;
  readonly money = money;
  readonly optionLabel = optionLabel;
  readonly transportOptions = transportOptions;
  readonly pricingOptions = pricingOptions;
  readonly collectionOptions = collectionOptions;
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly id = computed(() => this.params().get('id')!);
  private sequence = 0;
  constructor() {
    inject(DestroyRef).onDestroy(() => { ++this.sequence; });
    effect(() => {
      const current = this.store.current();
      if (!current) return;
      if (!this.tabs().some((item) => item.id === this.tab()))
        this.tab.set(this.priorityTab());
    });
    effect(() => {
      const id = this.context.selectedId();
      this.id();
      this.auth.generation();
      untracked(() => {
        ++this.sequence;
        this.store.reset(); this.failedImages.set(new Set());
        this.expandedAction.set(false); this.confirmingClose.set(false); this.adding.set(false);
        if (id) void this.load(id);
        else { this.loading.set(false); this.error.set(''); }
      });
    });
  }
  async load(id = this.context.selectedId()!) {
    const seq = ++this.sequence;
    this.loading.set(true);
    this.error.set('');
    this.failedImages.set(new Set());
    this.showAllOffers.set(false);
    try {
      await this.store.load(id, this.id());
    } catch (e) {
      if (seq === this.sequence) {
        this.error.set(apiMessage(e));
        this.store.current.set(null);
        this.loading.set(false);
      }
      return;
    }
    if (seq !== this.sequence) return;
    this.loading.set(false);
  }
  thumbnail(offer: OfferView) {
    const image = offer.images?.[0];
    const url = image?.thumbnailUrl || image?.displayUrl || '';
    return this.failedImages().has(url) ? '' : url;
  }
  thumbnailFailed(offer: OfferView) {
    const url = this.thumbnail(offer);
    if (url) this.failedImages.update((failed) => new Set([...failed, url]));
  }
  label(offer: OfferView) {
    return (
      offer.commercialLabel ||
      offer.catalog?.productName ||
      'Produit du groupage'
    );
  }
  variant(offer: OfferView) {
    return offer.catalog ? variantLabel(offer.catalog.attributes) : 'Détails du produit indisponibles';
  }
  excluded() {
    return (this.store.current()?.offers ?? []).map((o) => o.productVariantId!);
  }
  async perform(action: 'open' | 'close') {
    const id = this.context.selectedId();
    if (!id || this.store.busy()) return;
    this.error.set('');
    const seq = this.sequence, generation = this.auth.generation();
    try {
      const result = action === 'open' ? await this.store.open(id) : await this.store.close(id);
      if (seq !== this.sequence || generation !== this.auth.generation()) return;
      this.confirmingClose.set(false);
      this.toast.show(
        result.status === 'OPEN' ? 'Votre groupage est en ligne 🎉' : 'Les commandes sont fermées.',
      );
    } catch (e) {
      if (seq !== this.sequence || generation !== this.auth.generation()) return;
      this.error.set(apiMessage(e));
      this.toast.show(apiMessage(e), 'error');
    }
  }
  async add(line: GroupageLine) {
    const id = this.context.selectedId();
    if (!id || this.store.busy()) return;
    this.error.set('');
    const seq = this.sequence, generation = this.auth.generation();
    try {
      await this.store.add(id, line);
      if (seq !== this.sequence || generation !== this.auth.generation()) return;
      this.adding.set(false);
      this.toast.show('Produit ajouté au groupage.');
    } catch (e) {
      if (seq !== this.sequence || generation !== this.auth.generation()) return;
      this.error.set(apiMessage(e));
      this.toast.show(apiMessage(e), 'error');
    }
  }
  purchaseCreated(campaign: CampaignLifecycleView) {
    const current = this.store.current();
    if (
      current &&
      current.id === campaign.id &&
      current?.organizationId === campaign.organizationId &&
      (campaign.version ?? -1) >= (current.version ?? 0) &&
      current.status !== 'COMPLETED'
    )
      this.store.current.set({ ...current, status: campaign.status, version: campaign.version });
  }
  async copy() {
    try {
      if (!this.document.defaultView?.navigator.clipboard || !this.publicUrl()) throw new Error('Clipboard unavailable');
      await this.document.defaultView.navigator.clipboard.writeText(this.publicUrl());
      this.toast.show('Lien copié.');
    } catch {
      this.toast.show('Copie indisponible. Sélectionnez le lien pour le copier.', 'error');
    }
  }
  showSection(section: string) {
    this.tab.set(section); this.space.set('dossier'); this.expandedAction.set(false);
  }
  showPriority() { this.tab.set(this.priorityTab()); this.expandedAction.set(true); }
}
