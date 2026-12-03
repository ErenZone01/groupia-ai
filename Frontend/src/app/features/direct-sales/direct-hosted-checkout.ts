import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { DirectSalesApi } from './direct-sales.api';
import { safeSaspayCheckout } from '../checkout/public-order-session.service';
import { apiMessage } from '../../core/http/api-error';

@Injectable()
export class DirectHostedCheckout {
  private readonly api = inject(DirectSalesApi);
  readonly busy = signal(false);
  readonly started = signal(false);
  readonly error = signal('');
  private sequence = 0;
  constructor() { inject(DestroyRef).onDestroy(() => this.sequence++); }
  reset() { this.sequence++; this.busy.set(false); this.started.set(false); this.error.set(''); }

  async initiate(token: string, orderNumber: string, amount: number, email: string): Promise<string | null> {
    if (this.busy() || this.started() || !Number.isSafeInteger(amount) || amount <= 0) return null;
    const seq = ++this.sequence;
    this.busy.set(true); this.error.set('');
    try {
      const status = await this.api.directPaymentStatus(token);
      if (seq !== this.sequence) return null;
      if (status.orderNumber !== orderNumber || status.currency !== 'XOF' || status.acceptedTotalXof !== amount ||
        status.financialStatus !== 'PREPARED' || !status.paymentAvailable || !status.availableProviders?.includes('SASPAY')) {
        this.error.set('Le paiement de cette commande n’est pas encore disponible. Consultez son suivi sécurisé.');
        return null;
      }
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
      if (seq !== this.sequence) return null;
      const storageKey = 'groupia.direct-payment:' + Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
      const existing = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
      if (existing) {
        this.error.set('Une tentative existe déjà. Reprenez-la depuis le suivi de commande.');
        return null;
      }
      const key = crypto.randomUUID();
      // Same durable identity and format as the existing private tracking page.
      sessionStorage.setItem(storageKey, JSON.stringify({ key, provider: 'SASPAY', payerEmail: email.trim() || undefined }));
      this.started.set(true);
      const payment = await this.api.initiateDirectPayment(token, key, 'SASPAY', email.trim() || undefined);
      if (seq !== this.sequence) return null;
      const url = payment.currency === 'XOF' && payment.expectedAmount === amount && payment.status === 'PENDING' &&
        !payment.reconciliationRequired ? safeSaspayCheckout(payment.checkoutUrl ?? undefined) : null;
      if (!url) this.error.set('Le paiement doit être vérifié. Ne recommencez pas : consultez le suivi de commande.');
      return url;
    } catch (error) {
      if (seq === this.sequence) this.error.set(apiMessage(error) + ' Retrouvez la commande dans son suivi sécurisé.');
      return null;
    } finally { if (seq === this.sequence) this.busy.set(false); }
  }
}
