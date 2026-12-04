import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { apiTestProviders } from '../../testing/api-test';
import { HostedOrderCheckout } from './hosted-order-checkout';
import { CheckoutPaymentPolicy } from './checkout-payment-policy';
import { PublicOrderSessionService } from './public-order-session.service';

describe('Confirmation hébergée : politique, montant et reprise', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [...apiTestProviders(), HostedOrderCheckout, CheckoutPaymentPolicy] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(PublicOrderSessionService).save({ orderNumber: 'GRP-1', publicIdentifier: 'public', trackingToken: 'private', shippingLater: true });
  });
  afterEach(() => http.verify());
  const order = { orderNumber: 'GRP-1', currency: 'XOF', initialAmountDue: 5300,
    status: 'PENDING_PAYMENT', paymentDeadline: new Date(Date.now() + 600000).toISOString() };

  it('n’expose jamais une adresse technique et exige le vrai email si le serveur le demande', async () => {
    const policy = TestBed.inject(CheckoutPaymentPolicy);
    const pending = policy.load('ORDER');
    http.expectOne('/api/public/checkout/payment-policy?type=ORDER').flush({ provider: 'SASPAY', available: true, customerEmailRequired: true });
    await pending;
    expect(policy.acceptsEmail('')).toBe(false);
    expect(policy.acceptsEmail('personne@example.com')).toBe(true);
    const reload = policy.load('ORDER');
    http.expectOne('/api/public/checkout/payment-policy?type=ORDER').flush({ provider: 'SASPAY', available: true, customerEmailRequired: false });
    await reload;
    expect(policy.acceptsEmail('')).toBe(true);
  });

  it('ne lance aucun paiement si le montant serveur a changé après le récapitulatif', async () => {
    const flow = TestBed.inject(HostedOrderCheckout);
    const pending = flow.initiate(5300);
    http.expectOne('/api/public/orders/track').flush({ ...order, initialAmountDue: 5600 });
    expect(await pending).toBeNull();
    expect(flow.error()).toContain('montant a changé');
    http.expectNone('/api/public/orders/GRP-1/payments');
  });

  it('conserve la clé après perte réseau et ne change jamais de prestataire', async () => {
    const flow = TestBed.inject(HostedOrderCheckout);
    const first = flow.initiate(5300, 'cliente@example.com');
    http.expectOne('/api/public/orders/track').flush(order);
    await Promise.resolve();
    const payment = http.expectOne('/api/public/orders/GRP-1/payments');
    const key = payment.request.headers.get('Idempotency-Key');
    expect(payment.request.headers.get('Authorization')).toBeNull();
    expect(payment.request.body).toEqual({ provider: 'SASPAY', payerEmail: 'cliente@example.com' });
    payment.error(new ProgressEvent('error'));
    expect(await first).toBeNull();
    const retry = flow.initiate(5300, 'cliente@example.com');
    http.expectOne('/api/public/orders/track').flush(order); await Promise.resolve();
    const next = http.expectOne('/api/public/orders/GRP-1/payments');
    expect(next.request.headers.get('Idempotency-Key')).toBe(key);
    next.flush({ currency: 'XOF', expectedAmount: 5300, status: 'PENDING', reconciliationRequired: true, checkoutUrl: 'https://checkout.saspay.me/test' });
    expect(await retry).toBeNull();
    expect(TestBed.inject(PublicOrderSessionService).current()?.payment?.checkoutUrl).toBeUndefined();
  });

  it('refuse la redirection si la réponse de paiement annonce un autre montant', async () => {
    const flow = TestBed.inject(HostedOrderCheckout);
    const pending = flow.initiate(5300);
    http.expectOne('/api/public/orders/track').flush(order); await Promise.resolve();
    http.expectOne('/api/public/orders/GRP-1/payments').flush({ currency: 'XOF', expectedAmount: 1, status: 'PENDING', checkoutUrl: 'https://checkout.saspay.me/test' });
    expect(await pending).toBeNull();
    expect(TestBed.inject(PublicOrderSessionService).current()?.payment?.checkoutUrl).toBeUndefined();
  });
});
