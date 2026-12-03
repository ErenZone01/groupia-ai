import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PublicOrderApi } from './public-order-api';
import { PublicOrderSessionService, safeSaspayCheckout } from './public-order-session.service';
import { publicMessage } from './public-messages';

/** Starts only the hosted provider explicitly accepted in the final recap. */
@Injectable()
export class HostedOrderCheckout {
  private readonly api = inject(PublicOrderApi);
  private readonly session = inject(PublicOrderSessionService);
  readonly error = signal('');
  readonly busy = signal(false);

  async initiate(expectedAmount: number, payerEmail?: string): Promise<string | null> {
    const s = this.session.current();
    if (this.busy() || !s?.trackingToken || !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0) return null;
    this.busy.set(true); this.error.set('');
    try {
      const order = await firstValueFrom(this.api.track(s.trackingToken));
      if (this.session.current()?.trackingToken !== s.trackingToken) return null;
      if (order.orderNumber !== s.orderNumber || order.currency !== 'XOF' || order.initialAmountDue !== expectedAmount ||
        order.status !== 'PENDING_PAYMENT' || !order.paymentDeadline || !Number.isFinite(Date.parse(order.paymentDeadline)) || Date.parse(order.paymentDeadline) <= Date.now()) {
        this.error.set('La commande ou son montant a changé. Consultez le suivi avant de payer.');
        return null;
      }
      if (s.payment) return s.paymentProvider === 'SASPAY' && s.payment.status === 'PENDING' &&
        !s.payment.reconciliationRequired && s.payment.currency === 'XOF' && s.payment.expectedAmount === expectedAmount
        ? safeSaspayCheckout(s.payment.checkoutUrl) : null;
      if (s.paymentKey && (s.paymentProvider !== 'SASPAY' || s.paymentQuoteId)) {
        this.error.set('Une tentative existe déjà. Reprenez-la depuis le suivi de commande.');
        return null;
      }
      const key = s.paymentKey ?? crypto.randomUUID();
      this.session.update({ paymentKey: key, paymentProvider: 'SASPAY' });
      const payment = await firstValueFrom(this.api.initiate(s.orderNumber, s.trackingToken, key, undefined, 'SASPAY', payerEmail?.trim()));
      if (this.session.current()?.trackingToken !== s.trackingToken) return null;
      const matches = payment.expectedAmount === expectedAmount && payment.currency === 'XOF';
      const url = matches && payment.status === 'PENDING' && !payment.reconciliationRequired
        ? safeSaspayCheckout(payment.checkoutUrl) : null;
      this.session.update({ payment: { ...payment, checkoutUrl: url ?? undefined } });
      if (!url) this.error.set('Le paiement doit être vérifié. Retrouvez son état dans le suivi de commande.');
      return url;
    } catch (error) {
      this.error.set(publicMessage(error));
      return null;
    } finally { this.busy.set(false); }
  }
}
