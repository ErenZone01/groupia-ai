import { Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { RouterLink } from '@angular/router';
import type { CampaignSettlement, MerchantPayoutView } from '../../api/generated/models';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { Card } from '../../shared/ui/card';
import { Button } from '../../shared/ui/button';
import { Skeleton } from '../../shared/feedback/skeleton';
import { money } from '../../shared/utils/display';
import { refundMethod } from '../../shared/ui/refund-summary';
import { MerchantSettlementStore, type DirectSettlement } from './merchant-settlement.store';
import { MerchantBalanceSummary } from './merchant-balance-summary';
import { PayoutDestinationEditor } from './payout-destination-editor';
import { ProviderCollectionsPage } from './provider-collections.page';
import { Tabs } from '../../shared/ui/tabs';
export function payoutLabel(status?: string): string {
  return (
    (
      {
        CREATED: 'Demande enregistrée',
        PENDING: 'Versement en cours',
        SUCCEEDED: 'Versé',
        FAILED: 'Échec confirmé — nouvelle demande possible si fonds disponibles',
        CANCELLED: 'Annulé',
        NON_EXECUTE: 'Non exécuté — réserve libérée après vérification',
        REVIEW_REQUIRED: 'À vérifier',
      } as Record<string, string>
    )[status ?? ''] ?? 'À vérifier'
  );
}
@Component({
  selector: 'g-settlements-page',
  providers: [MerchantSettlementStore],
  imports: [RouterLink, FormsModule, Card, Button, Skeleton, MerchantBalanceSummary, PayoutDestinationEditor, ProviderCollectionsPage, Tabs],
  templateUrl: './settlements.page.html',
  styleUrl: './settlements.page.scss',
  styles: `
    .sections {
      display: grid;
      gap: var(--s5);
      min-width: 0;
    }
    h2 {
      margin-bottom: var(--s3);
    }
    article {
      padding: var(--s4) 0;
      border-bottom: 1px solid var(--border);
      min-width: 0;
    }
    p,
    h3 {
      overflow-wrap: anywhere;
    }
    p {
      margin: var(--s3) 0;
    }
    dialog {
      margin: auto;
      width: min(32rem, calc(100vw - 2rem));
      max-height: 85dvh;
      overflow-y: auto;
      background: var(--surface);
      color: var(--text);
      padding: var(--s5);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
    }
    dialog::backdrop {
      background: color-mix(in srgb, var(--text) 40%, transparent);
    }
  `,
})
export class SettlementsPage {
  readonly store = inject(MerchantSettlementStore);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BoutiqueContextService);
  readonly selected = signal<CampaignSettlement | null>(null);
  readonly selectedDirect = signal<DirectSettlement | null>(null);
  readonly editing = signal(false);
  readonly requestedAmount = signal(0);
  readonly tab = signal('overview');
  readonly tabs = [{ id: 'overview', label: 'Aperçu' }, { id: 'collections', label: 'Encaissements' }, { id: 'history', label: 'Retraits' }];
  readonly sourcesExpanded = signal(false);
  readonly sourceType = signal('ALL');
  readonly historyState = signal('ALL');
  readonly historyRows = computed(() => {
    const rows = this.store.history().filter((p) => this.historyState() === 'ALL'
      || (this.historyState() === 'PENDING' ? ['CREATED', 'PENDING', 'REVIEW_REQUIRED'].includes(p.status ?? '') : p.status === this.historyState()));
    return this.tab() === 'overview' ? rows.slice(0, 2) : rows;
  });
  readonly attention = computed(() => this.store.history().filter((p) => p.reconciliationRequired || p.status === 'REVIEW_REQUIRED').length);
  readonly unavailable = computed(() => {
    const b = this.store.balance();
    const values = [b?.collectedBalance, b?.availableForPayout, b?.reservedForPayout];
    return values.every((v) => typeof v === 'number' && Number.isSafeInteger(v))
      ? Math.max(0, values[0]! - values[1]! - values[2]!) : undefined;
  });
  readonly maximum = computed(() => this.store.maximumAmount(
    this.selected()?.availableForPayout ?? this.selectedDirect()?.availableForPayout ?? 0));
  readonly modal = viewChild<ElementRef<HTMLDialogElement>>('modal');
  readonly money = money;
  readonly date = (value?: string) => value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Dakar' }).format(new Date(value)) : 'Date indisponible';
  readonly method = refundMethod;
  readonly status = payoutLabel;
  readonly payoutSource = (p: MerchantPayoutView) =>
    (p as MerchantPayoutView & { directOrderId?: string | null }).directOrderId
      ? 'Vente directe'
      : 'Groupage';
  constructor() {
    effect(() => {
      this.auth.generation();
      const org = this.context.selectedId();
      untracked(() => {
      this.selected.set(null);
      this.selectedDirect.set(null);
      this.editing.set(false);
      this.sourcesExpanded.set(false);
      this.sourceType.set('ALL'); this.historyState.set('ALL'); this.tab.set('overview');
      if (!org) this.store.clear();
      else void this.store.load(org);
      this.modal()?.nativeElement.close();
      });
    });
  }
  ask(row: CampaignSettlement) {
    if (!this.store.deductedFees) {
      this.selectedDirect.set(null);
      this.selected.set(row);
      this.modal()?.nativeElement.showModal();
      return;
    }
    this.store.discardQuote();
    this.requestedAmount.set(this.store.maximumAmount(row.availableForPayout ?? 0));
    this.selectedDirect.set(null);
    this.selected.set(row);
    this.modal()?.nativeElement.showModal();
  }
  askDirect(row: DirectSettlement) {
    if (!this.store.deductedFees) {
      this.selected.set(null);
      this.selectedDirect.set(row);
      this.modal()?.nativeElement.showModal();
      return;
    }
    this.store.discardQuote();
    this.requestedAmount.set(this.store.maximumAmount(row.availableForPayout));
    this.selected.set(null);
    this.selectedDirect.set(row);
    this.modal()?.nativeElement.showModal();
  }
  changeAmount(event: Event) {
    const value = Number((event.target as HTMLInputElement).value);
    this.requestedAmount.set(value);
    this.store.discardQuote();
  }
  async calculateQuote() {
    const campaign = this.selected();
    const direct = this.selectedDirect();
    const available = campaign?.availableForPayout ?? direct?.availableForPayout ?? 0;
    const amount = this.requestedAmount();
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > this.maximum() || amount > available) {
      this.store.error.set(
        'Choisissez un montant entier positif dans le solde disponible et les limites autorisées.',
      );
      return;
    }
    if (direct) await this.store.prepareQuote(direct.directOrderId, true, amount);
    else if (campaign?.campaignId)
      await this.store.prepareQuote(campaign.campaignId, false, amount);
  }
  close() {
    if (!this.store.busy()) {
      this.modal()?.nativeElement.close();
      this.selected.set(null);
      this.selectedDirect.set(null);
      this.store.discardQuote();
    }
  }
  cancel(e: Event) {
    if (this.store.busy()) e.preventDefault();
    else {
      this.selected.set(null);
      this.selectedDirect.set(null);
    }
  }
  async confirm() {
    const campaignId = this.selected()?.campaignId;
    const directOrderId = this.selectedDirect()?.directOrderId;
    if (this.store.busy() || (!campaignId && !directOrderId)) return;
    if (this.store.deductedFees && !this.store.quote()) {
      this.store.error.set('Le devis de retrait est indispensable avant confirmation.');
      return;
    }
    const generation = this.auth.generation(), org = this.context.selectedId();
    if (directOrderId) await this.store.requestDirect(directOrderId);
    else if (campaignId) await this.store.request(campaignId);
    if (generation !== this.auth.generation() || org !== this.context.selectedId()) return;
    if (!this.store.quote()) { this.close(); this.tab.set('history'); }
  }
  async save(d: { method: string; phone: string; holder: string; confirmed: boolean }) {
    const generation = this.auth.generation(), org = this.context.selectedId();
    await this.store.saveDestination(d.method, d.phone, d.holder, d.confirmed);
    if (generation !== this.auth.generation() || org !== this.context.selectedId()) return;
    if (!this.store.error()) this.editing.set(false);
  }
  inspectSources() { this.sourcesExpanded.set(true); }
}
