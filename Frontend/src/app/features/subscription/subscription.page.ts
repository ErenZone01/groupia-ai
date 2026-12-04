import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { SubscriptionAccessView } from '../../api/generated/models';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { Card } from '../../shared/ui/card';
import { Button } from '../../shared/ui/button';
import { Input } from '../../shared/forms/input';
import { Skeleton } from '../../shared/feedback/skeleton';
import { money } from '../../shared/utils/display';
import { SubscriptionStore } from './subscription.store';
import { Tabs } from '../../shared/ui/tabs';
import { AuthService } from '../../core/auth/auth.service';

const statusLabels: Record<string, string> = {
  TRIALING: 'Essai gratuit',
  ACTIVE: 'Actif',
  PAST_DUE: 'À renouveler',
  SUSPENDED: 'Suspendu',
  CANCELED: 'Annulé',
};

@Component({
  selector: 'g-subscription-page',
  imports: [RouterLink, Card, Button, Input, Skeleton, Tabs],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Votre boutique</p>
        <h1>Abonnement</h1>
      </div>
      <a gButton variant="secondary" routerLink="/app/boutique">Ma boutique</a>
    </div>
    @if (store.error()) {
      <p class="notice" role="alert">{{ store.error() }}</p>
    }
    @if (store.loading() && !store.details()) {
      <g-skeleton />
      <g-skeleton />
    }
    @if (store.details(); as details) {
      @if (details.access; as access) {
        <g-tabs id="subscription-tabs" [tabs]="tabs" [(active)]="tab" label="Abonnement">
        <div class="sections" [class.invoice-mode]="tab() === 'invoices'">
          @if (tab() === 'overview') {
          <g-card class="plan-card">
            <h2>Groupia {{ access.billingInterval === 'MONTHLY' ? '· Mensuel' : '' }}</h2>
            <p class="status">{{ statusLabel(access.status) }}</p>
            @if (details.planConfigured) {
              <p class="plan-price">{{ money(access.planAmount ?? store.preview()?.amount, access.currency ?? store.preview()?.currency) }}<small>{{ access.billingInterval === 'MONTHLY' ? ' / mois' : '' }}</small></p>
            }
            @if (access.status === 'TRIALING') {
              <p>Votre essai gratuit se termine le {{ date(access.trialEndsAt) }}.</p>
            } @else if (access.status === 'ACTIVE') {
              <p>Votre période payée se termine le {{ date(access.currentPeriodEndsAt) }}.</p>
            } @else {
              <p>
                Votre abonnement a expiré ou nécessite une vérification. Renouvelez pour un nouveau
                mois d’accès. Les commandes, les groupages déjà ouverts et les opérations en cours
                restent accessibles.
              </p>
            }
            @if (remainingDays(access); as days) { <p>{{ days }} jours restants</p> }
          </g-card>
          <g-card class="renewal-card">
            <h2>{{ store.futurePaid() ? 'Prochaine période réglée' : store.currentInvoice() ? 'Paiement à suivre' : access.status === 'TRIALING' ? 'Après votre essai' : 'Renouvellement' }}</h2>
            @if (!store.renewalWindowOpen()) {
              <p class="notice" role="status">
                Votre abonnement est à jour : aucun nouveau paiement n'est nécessaire.
                @if (store.renewalOpensAt(); as opensAt) {
                  Le renouvellement sera disponible à partir du {{ date(opensAt) }}.
                }
              </p>
            }
            @if (!details.billingProviderAvailable) {
              <p class="notice">
                Le paiement d'abonnement n'est pas disponible pour le moment. Aucun nouveau paiement
                ne sera envoyé.
              </p>
            } @else if (!details.planConfigured) {
              <p class="notice">Le tarif n'est pas encore configuré.</p>
            }
            @if (store.futurePaid(); as paid) {
              <p class="notice">
                Prochaine période déjà réglée : {{ date(paid.periodStart) }} →
                {{ date(paid.periodEnd) }}.
              </p>
            } @else if (store.currentInvoice(); as invoice) {
              <p>
                {{ date(invoice.periodStart) }} → {{ date(invoice.periodEnd) }} ·
                {{ money(invoice.amount, invoice.currency) }}
              </p>
              @if (invoice.paymentStatus === 'REVIEW_REQUIRED') {
                <p class="notice" role="status">Paiement à vérifier.</p>
              } @else if (invoice.paymentStatus === 'SETTLED') {
                <p class="notice" role="status">
                  Paiement reçu. Activation en cours de traitement.
                </p>
              } @else if (invoice.attemptInProgress) {
                <p class="notice" role="status">Paiement en attente de confirmation.</p>
              }
              @if (
                details.canManageSubscription &&
                invoice.canPay &&
                store.renewalWindowOpen() &&
                (details.availableProviders ?? ['BICTORYS']).includes('BICTORYS')
              ) {
                <button
                  gButton
                  [disabled]="store.busy() || !details.billingProviderAvailable"
                  (click)="store.pay()"
                >
                  Payer avec Bictorys
                </button>
              }
            } @else {
              @if (store.preview(); as preview) {
                <p>
                  Prochaine période : {{ date(preview.periodStart) }} →
                  {{ date(preview.periodEnd) }}
                </p>
                <p>{{ money(preview.amount, preview.currency) }}</p>
              }
              @if (
                details.canManageSubscription &&
                store.renewalWindowOpen() &&
                (details.availableProviders ?? ['BICTORYS']).includes('BICTORYS')
              ) {
                <button
                  gButton
                  [disabled]="
                    store.busy() ||
                    !details.billingProviderAvailable ||
                    !details.planConfigured ||
                    !details.billingContact?.phoneE164
                  "
                  (click)="store.pay()"
                >
                  {{ access.status === 'TRIALING' ? 'Payer maintenant' : 'Payer avec Bictorys' }}
                </button>
              }
            }
            @if (
              details.renewal?.reminder === 'DUE_SOON' || details.renewal?.reminder === 'OVERDUE'
            ) {
              <p class="notice" role="status">
                Renouvellement à prévoir : {{ date(details.renewal?.dueAt) }}.
              </p>
            }
            @if (
              details.canManageSubscription &&
              store.hasProvider('SASPAY') &&
              store.renewalWindowOpen() &&
              !store.futurePaid() &&
              (!store.currentInvoice() || store.currentInvoice()?.canPay)
            ) {
              <button
                gButton
                variant="secondary"
                [disabled]="store.busy() || !!store.currentInvoice()?.reconciliationRequired"
                (click)="store.pay(undefined, true)"
              >
                Payer l'abonnement avec SasPay
              </button>
              <p class="help">
                Choisissez Wave, Orange Money ou un autre moyen disponible sur SasPay.
                Des frais supplémentaires peuvent être appliqués par le partenaire ou l'opérateur mobile. Vérifiez le montant final dans Wave ou Orange Money avant de confirmer.
              </p>
            }
            @if (details.canManageSubscription && store.checkoutUrl(); as url) {
              <a gButton [href]="url" target="_blank" rel="noopener noreferrer"
                >Ouvrir le paiement sécurisé</a
              >
            }
            <button
              gButton
              variant="secondary"
              [disabled]="store.loading() || store.busy()"
              (click)="store.refresh()"
            >
              {{ paymentRefreshLabel() }}
            </button>
            <p class="help">
              Renouvellement manuel : chaque période est payée à votre initiative, sans prélèvement
              automatique. Seule la confirmation serveur valide le règlement.
            </p>
          </g-card>

          <g-card class="billing-card">
            <h2>Coordonnées de facturation</h2>
            <p>{{ details.billingContact?.name || 'À renseigner avant le premier règlement.' }}</p>
            <p>{{ details.billingContact?.phoneE164 }}</p>
            <p>{{ details.billingContact?.email }}</p>
            @if (details.canManageSubscription) {
              <details [open]="!details.billingContact?.phoneE164"><summary>Modifier les coordonnées</summary>
              <form (submit)="saveContact($event)">
                <label>
                  Nom du titulaire
                  <input
                    gInput
                    name="name"
                    required
                    maxlength="160"
                    [value]="name"
                    (input)="name = inputValue($event)"
                  />
                </label>
                <label>
                  Téléphone sénégalais
                  <input
                    gInput
                    name="phone"
                    type="tel"
                    required
                    pattern="\\+221[0-9]{9}"
                    placeholder="+221771234567"
                    [value]="phone"
                    (input)="phone = inputValue($event)"
                  />
                </label>
                <label>
                  Courriel <span>(nécessaire avec SasPay, ainsi que le prénom et le nom)</span>
                  <input
                    gInput
                    name="email"
                    type="email"
                    maxlength="254"
                    [value]="email"
                    (input)="email = inputValue($event)"
                  />
                </label>
                <button gButton type="submit" [disabled]="store.busy()">
                  Enregistrer les coordonnées
                </button>
              </form>
              </details>
            } @else {
              <p>{{ details.billingContact?.name }}</p>
              <p>{{ details.billingContact?.phoneE164 }}</p>
              <p>{{ details.billingContact?.email || 'Aucun courriel renseigné.' }}</p>
              <p>Seule la propriétaire peut modifier les coordonnées de facturation.</p>
            }
          </g-card>
          }

          <g-card class="invoices-card">
            <div class="invoice-heading"><h2>{{ tab() === 'overview' ? 'Dernières factures' : 'Factures' }}</h2>
              @if (tab() === 'overview') { <button gButton variant="ghost" (click)="tab.set('invoices')">Tout voir</button> }
            </div>
            @for (invoice of tab() === 'overview' ? store.invoices().slice(0, 2) : store.invoices(); track invoice.id) {
              <article>
                <p>
                  {{ date(invoice.periodStart) }} → {{ date(invoice.periodEnd) }} ·
                  {{ money(invoice.amount, invoice.currency) }}
                </p>
                <p>
                  {{
                    invoice.status === 'PAID'
                      ? 'Payée'
                      : invoice.status === 'EXPIRED'
                        ? 'Expirée'
                        : 'À régler'
                  }}
                </p>
              </article>
            } @empty {
              <p>Aucune facture émise.</p>
            }
            @if (tab() === 'invoices') {
            <h2>Historique des paiements</h2>
            @for (period of store.history(); track period.periodStart) {
              <article>
                <h3>{{ money(period.amount, period.currency) }} · {{ period.planCode }}</h3>
                <p>
                  {{ date(period.periodStart) }} – {{ date(period.periodEnd) }} ·
                  {{ period.status === 'PAID' ? 'Réglé' : 'En attente' }}
                </p>
                @if (period.paidAt) {
                  <p>Confirmation : {{ date(period.paidAt) }}</p>
                }
              </article>
            } @empty {
              <p>Aucune période payée enregistrée.</p>
            }
            }
          </g-card>
        </div>
        </g-tabs>
      }
    }
  `,
  styles: `
    .sections {
      display: grid;
      grid-template-columns:minmax(0,1fr) minmax(0,1fr);
      gap: var(--s5);
      min-width: 0;
      align-items:start;
    }
    .plan-card { grid-column:1; grid-row:1; --surface:#272a2f; --text:#fff; --muted:#d1d3d7; --primary:#f3a58c; color:#fff; }
    .plan-card h2 { font-size:13px; font-weight:400; }
    .plan-price { font-size:30px; font-weight:650; overflow-wrap:anywhere; }
    .plan-price small { font-size:13px; font-weight:400; }
    .renewal-card { grid-column:1; grid-row:2; }
    .billing-card { grid-column:2; grid-row:1; }
    .invoices-card { grid-column:2; grid-row:2; }
    .invoice-mode { grid-template-columns:1fr; }
    .invoice-mode .invoices-card { grid-column:1; grid-row:auto; }
    .invoice-heading { display:flex; justify-content:space-between; align-items:center; gap:12px; }
    .invoice-heading h2 { margin:0; }
    summary { cursor:pointer; min-height:44px; padding:12px 0; color:var(--primary); font-size:13px; }
    h2 { font-size:17px; }
    p { font-size:13px; overflow-wrap:anywhere; }
    @media(max-width:850px) { .sections { grid-template-columns:1fr; } .plan-card,.renewal-card,.billing-card,.invoices-card { grid-column:1; grid-row:auto; } }
    h2 {
      margin-bottom: var(--s3);
    }
    .status {
      color: var(--primary);
      font-weight: 600;
    }
    p {
      margin: var(--s3) 0;
    }
    .notice {
      padding: var(--s3);
      border-radius: var(--radius-sm);
      background: var(--surface-alt);
    }
    .help,
    label span {
      color: var(--muted);
      font-size: var(--text-xs);
    }
    form {
      display: grid;
      gap: var(--s4);
      max-width: 32rem;
    }
    label {
      display: grid;
      gap: var(--s2);
      font-size: var(--text-sm);
    }
    article {
      padding: var(--s4) 0;
      border-bottom: 1px solid var(--border);
    }
    article:last-child {
      border-bottom: 0;
    }
  `,
})
export class SubscriptionPage {
  readonly store = inject(SubscriptionStore);
  private readonly context = inject(BoutiqueContextService);
  private readonly auth = inject(AuthService);
  readonly tab = signal('overview');
  readonly tabs = [{ id: 'overview', label: 'Aperçu' }, { id: 'invoices', label: 'Factures' }];
  name = '';
  phone = '';
  email = '';
  readonly money = money;
  readonly date = (value?: string) => value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Africa/Dakar' }).format(new Date(value)) : '—';
  remainingDays(access: SubscriptionAccessView) {
    if (!['TRIALING', 'ACTIVE'].includes(access.status ?? '')) return null;
    const end = Date.parse((access.status === 'TRIALING' ? access.trialEndsAt : access.currentPeriodEndsAt) ?? '');
    return Number.isFinite(end) ? Math.max(0, Math.ceil((end - Date.now()) / 86400000)) : null;
  }
  readonly statusLabel = (value?: SubscriptionAccessView['status']) =>
    statusLabels[value ?? ''] ?? 'Indisponible';

  paymentRefreshLabel(): string {
    const invoice = this.store.currentInvoice();
    return invoice?.attemptInProgress ||
      invoice?.reconciliationRequired ||
      invoice?.paymentStatus === 'REVIEW_REQUIRED' ||
      invoice?.paymentStatus === 'SETTLED' ||
      this.store.checkoutUrl()
      ? 'Vérifier le paiement'
      : 'Actualiser mon abonnement';
  }

  constructor() {
    effect(() => {
      const organizationId = this.context.selectedId();
      this.auth.generation();
      untracked(() => {
      this.tab.set('overview');
      if (!organizationId) {
        this.store.clear();
        return;
      }
      void this.store.load(organizationId);
      });
    });
    effect(() => {
      const contact = this.store.details()?.billingContact;
      this.name = contact?.name ?? '';
      this.phone = contact?.phoneE164 ?? '';
      this.email = contact?.email ?? '';
    });
  }

  inputValue(event: Event): string {
    return event.target instanceof HTMLInputElement ? event.target.value : '';
  }

  async saveContact(event: Event) {
    event.preventDefault();
    await this.store.saveBillingContact({
      name: this.name.trim(),
      phoneE164: this.phone.trim(),
      email: this.email.trim() || undefined,
    });
  }
}
