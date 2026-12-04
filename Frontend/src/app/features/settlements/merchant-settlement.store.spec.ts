import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { MerchantBalance, PayoutDestinationView } from '../../api/generated/models';
import { MerchantSettlementControllerService } from '../../api/generated/services';
import { AuthService } from '../../core/auth/auth.service';
import { MerchantSettlementStore } from './merchant-settlement.store';

const direct = {
  directOrderId: 'direct-order-1',
  orderNumber: 'DIR-000000000001',
  status: 'COMPLETED',
  currency: 'XOF',
  provider: 'SIMULATED',
  accountReference: 'hash',
  grossMerchantCollections: 20000,
  platformFees: 0,
  eligibleBalance: 20000,
  merchantPayouts: 0,
  reservedForPayout: 0,
  availableForPayout: 20000,
  deficit: 0,
};

describe('Versements unifiés - vente directe', () => {
  const session = signal(1);
  let api: {
    merchantBalance: ReturnType<typeof vi.fn>;
    merchantPayoutDestination: ReturnType<typeof vi.fn>;
    merchantPayoutHistory: ReturnType<typeof vi.fn>;
  };
  let http: HttpTestingController;
  let store: MerchantSettlementStore;

  beforeEach(() => {
    sessionStorage.clear();
    session.set(1);
    const balance = {
      currency: 'XOF',
      campaigns: [],
      directOrders: [direct],
      canManageSettlements: true,
      canManageDestination: true,
      providerAvailable: true,
    } as unknown as MerchantBalance;
    const destination = {
      id: 'destination-1',
      method: 'WAVE',
      maskedPhone: '+221 ••• •• 4567',
      holderName: 'Vendeuse',
    } as PayoutDestinationView;
    api = {
      merchantBalance: vi.fn(() => of(balance)),
      merchantPayoutDestination: vi.fn(() => of(destination)),
      merchantPayoutHistory: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        MerchantSettlementStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { generation: session, commandScope: signal('test-session') } },
        { provide: MerchantSettlementControllerService, useValue: api },
      ],
    });
    store = TestBed.inject(MerchantSettlementStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the shared payout destination, idempotency and direct-order endpoint', async () => {
    await store.load('shop-1');
    expect(store.directOrders()).toHaveLength(1);
    const action = store.requestDirect('direct-order-1');
    const pending = http.expectOne(
      '/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts',
    );
    expect(pending.request.method).toBe('POST');
    expect(pending.request.body).toEqual({
      destinationId: 'destination-1',
      confirmed: true,
    });
    expect(pending.request.headers.get('Idempotency-Key')).toMatch(
      /^[0-9a-f-]{36}$/i,
    );
    pending.flush({ id: 'payout-1', status: 'PENDING' });
    await action;
    expect(api.merchantBalance).toHaveBeenCalledTimes(2);
    expect(store.error()).toContain('aucun versement confirmé');
  });

  it('requires a DEDUCTED seller quote and submits its exact ID and amount', async () => {
    const b = {
      currency: 'XOF',
      campaigns: [],
      directOrders: [direct],
      canManageSettlements: true,
      canManageDestination: true,
      providerAvailable: true,
      payoutFeePolicy: 'DEDUCTED',
      payoutPolicy: { mode: 'GENERAL', currency: 'XOF', maximumPerRequest: 3000, remainingDailyAllowance: 4000, directPayoutsEnabled: true, methods: ['WAVE'] },
    } as unknown as MerchantBalance;
    api.merchantBalance.mockReturnValue(of(b));
    await store.load('shop-1');

    await store.requestDirect('direct-order-1');
    http.expectNone(
      '/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts',
    );
    expect(store.error()).toContain('Devis de retrait');

    const quotePromise = store.prepareQuote('direct-order-1', true, 1000);
    const getQuote = http.expectOne(req =>
      req.method === 'GET'
      && req.url === '/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payout-quote'
      && req.params.get('destinationId') === 'destination-1'
      && req.params.get('amount') === '1000',
    );
    getQuote.flush({
      quoteId: 'quote-1',
      destinationId: 'destination-1',
      method: 'WAVE',
      maskedPhone: '+221 ••• 4567',
      grossAmount: 1000,
      providerFee: 37,
      netAmount: 963,
      currency: 'XOF',
      feeChargeMode: 'DEDUCTED',
      expiresAt: new Date(Date.now() + 180_000).toISOString(),
    });
    expect(await quotePromise).toBe(true);
    expect(store.quote()?.netAmount).toBe(963);

    const action = store.requestDirect('direct-order-1');
    const payout = http.expectOne(
      '/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts',
    );
    expect(payout.request.body).toEqual({
      destinationId: 'destination-1',
      feeQuoteId: 'quote-1',
      confirmed: true,
    });
    payout.flush({ id: 'payout-1', status: 'PENDING' });
    await action;
    expect(store.quote()).toBeNull();
  });

  it('does not initiate a payout if no direct funds are withdrawable', async () => {
    await store.load('shop-1');
    store.directOrders.set([{ ...direct, availableForPayout: 0 }]);
    await store.requestDirect('direct-order-1');
    http.expectNone(
      '/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts',
    );
  });

  it('does not expose a previous shops direct-sale positions after logout', async () => {
    await store.load('shop-1');
    expect(store.directOrders()).toHaveLength(1);
    store.clear();
    expect(store.directOrders()).toHaveLength(0);
    expect(store.balance()).toBeNull();
  });

  it('retains an uncertain request across store recreation and clears it only after terminal server history', async () => {
    await store.load('shop-1');
    const action = store.requestDirect('direct-order-1');
    const post = http.expectOne('/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts');
    const key = post.request.headers.get('Idempotency-Key');
    expect(sessionStorage.getItem('groupia.payout-pending:test-session:shop-1')).toContain(key);
    post.error(new ProgressEvent('error'));
    await action;
    store.clear();
    await store.load('shop-1');
    expect(store.blocked('direct-order-1', true)).toBe(true);
    await store.requestDirect('direct-order-1');
    http.expectNone('/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts');
    api.merchantPayoutHistory.mockReturnValue(of([{ id: 'resolved', directOrderId: 'direct-order-1', status: 'NON_EXECUTE' }]));
    await store.load('shop-1');
    expect(store.blocked('direct-order-1', true)).toBe(false);
    expect(sessionStorage.getItem('groupia.payout-pending:test-session:shop-1')).toBeNull();
  });

  it('does not send a new payout when durable recovery cannot be saved', async () => {
    await store.load('shop-1');
    const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Unavailable'); });
    await store.requestDirect('direct-order-1');
    http.expectNone('/api/organizations/shop-1/direct-orders/direct-order-1/merchant-payouts');
    expect(store.error()).toContain('Aucun retrait envoyé');
    storage.mockRestore();
  });

  it('uses configured limits above the former pilot ceiling and fails closed without policy', async () => {
    await store.load('shop-1');
    store.balance.update((b) => ({ ...b!, payoutFeePolicy: 'DEDUCTED' }));
    expect(store.maximumAmount(20000)).toBe(0);
    store.balance.update((b) => ({ ...b!, payoutPolicy: { mode: 'GENERAL', currency: 'XOF', maximumPerRequest: 5000, remainingDailyAllowance: 3500 } }));
    expect(store.maximumAmount(20000)).toBe(3500);
    expect(store.maximumAmount(2500)).toBe(2500);
    store.balance.update((b) => ({ ...b!, payoutPolicy: { ...b!.payoutPolicy, mode: 'DISABLED' } }));
    expect(store.maximumAmount(20000)).toBe(0);
  });
});
