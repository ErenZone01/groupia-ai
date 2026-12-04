import { TestBed } from '@angular/core/testing';
import { DirectSalesApi } from './direct-sales.api';
import { DirectHostedCheckout } from './direct-hosted-checkout';

describe('Confirmation directe hébergée', () => {
  const status = { orderNumber: 'DIR-1', currency: 'XOF', acceptedTotalXof: 8800, financialStatus: 'PREPARED',
    paymentAvailable: true, availableProviders: ['SASPAY'] };
  let api: { directPaymentStatus: ReturnType<typeof vi.fn>; initiateDirectPayment: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    sessionStorage.clear();
    api = { directPaymentStatus: vi.fn(async () => status), initiateDirectPayment: vi.fn(async () => ({
      currency: 'XOF', expectedAmount: 8800, status: 'PENDING', reconciliationRequired: false,
      checkoutUrl: 'https://checkout.saspay.me/test',
    })) };
    TestBed.configureTestingModule({ providers: [DirectHostedCheckout, { provide: DirectSalesApi, useValue: api }] });
  });

  it('vérifie le montant et le prestataire autorisé pour cette commande avant initiation', async () => {
    api.directPaymentStatus.mockResolvedValue({ ...status, acceptedTotalXof: 9900 });
    const flow = TestBed.inject(DirectHostedCheckout);
    expect(await flow.initiate('secret', 'DIR-1', 8800, '')).toBeNull();
    expect(api.initiateDirectPayment).not.toHaveBeenCalled();
    api.directPaymentStatus.mockResolvedValue({ ...status, availableProviders: ['BICTORYS'] });
    expect(await flow.initiate('secret', 'DIR-1', 8800, '')).toBeNull();
    expect(api.initiateDirectPayment).not.toHaveBeenCalled();
  });

  it('conserve une seule clé après timeout et laisse la reprise au suivi privé', async () => {
    api.initiateDirectPayment.mockRejectedValue(new Error('timeout'));
    const flow = TestBed.inject(DirectHostedCheckout);
    expect(await flow.initiate('secret', 'DIR-1', 8800, 'cliente@example.com')).toBeNull();
    expect(flow.started()).toBe(true);
    const key = Object.keys(sessionStorage).find(k => k.startsWith('groupia.direct-payment:'))!;
    const command = JSON.parse(sessionStorage.getItem(key)!);
    expect(command.provider).toBe('SASPAY');
    expect(command.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(key).not.toContain('secret');
    flow.reset();
    expect(await flow.initiate('secret', 'DIR-1', 8800, 'cliente@example.com')).toBeNull();
    expect(api.initiateDirectPayment).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sessionStorage.getItem(key)!).key).toBe(command.key);
  });

  it('ne redirige jamais une tentative incertaine', async () => {
    api.initiateDirectPayment.mockResolvedValue({ currency: 'XOF', expectedAmount: 8800, status: 'PENDING',
      reconciliationRequired: true, checkoutUrl: 'https://checkout.saspay.me/test' });
    const flow = TestBed.inject(DirectHostedCheckout);
    expect(await flow.initiate('secret', 'DIR-1', 8800, '')).toBeNull();
    expect(flow.error()).toContain('Ne recommencez pas');
  });

  it('ignore une réponse tardive après changement de boutique', async () => {
    let resolve!: (value: unknown) => void;
    api.directPaymentStatus.mockImplementation(() => new Promise(r => { resolve = r; }));
    const flow = TestBed.inject(DirectHostedCheckout);
    const result = flow.initiate('secret', 'DIR-1', 8800, '');
    flow.reset(); resolve(status);
    expect(await result).toBeNull();
    expect(api.initiateDirectPayment).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
  });
});
