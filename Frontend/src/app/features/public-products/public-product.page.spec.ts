import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { GroupiaApi } from '../../api/groupia-api';
import { CartStore } from '../checkout/cart.store';
import { DirectCartStore } from '../direct-sales/direct-cart.store';
import { DirectSalesApi } from '../direct-sales/direct-sales.api';
import { PublicProductPage } from './public-product.page';
import { productGroups } from './product-groups';

describe('Fiches publiques : identité, options et quantités', () => {
  const offers = [
    { id: 'black-m', attributes: { Couleur: 'Noir', Taille: 'M' }, stockAvailable: 3 },
    { id: 'white-l', attributes: { Couleur: 'Blanc', Taille: 'L' }, stockAvailable: 1 },
    { id: 'black-l', attributes: { Couleur: 'Noir', Taille: 'L' }, stockAvailable: 0 },
  ].map(o => ({ ...o, productId: 'product', variantId: 'variant-' + o.id, productName: 'Chemise',
    priceXof: 2500, published: true, usable: true, version: 1, description: null, saleUnit: 'UNIT', imageUrl: null }));
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let api: { publicStore: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    sessionStorage.clear();
    params = new BehaviorSubject(convertToParamMap({ publicIdentifier: 'shop', productId: 'product' }));
    api = { publicStore: vi.fn(async () => ({ offers, publicIdentifier: 'shop' })) };
    TestBed.configureTestingModule({ providers: [
      { provide: DirectSalesApi, useValue: api }, { provide: GroupiaApi, useValue: {} },
      { provide: ActivatedRoute, useValue: { paramMap: params, snapshot: {
        data: { mode: 'DIRECT' }, get paramMap() { return params.value; },
      } } },
    ] });
  });

  it('ne fusionne ni les produits homonymes ni les offres d’une même variante', () => {
    const input = [{ product: 'a', id: '1' }, { product: 'b', id: '2' }, { product: 'a', id: '3' }, { id: '4' }];
    expect(productGroups(input, o => o.product, o => o.id).map(g => [g.id, g.offers.map(o => o.id)]))
      .toEqual([['a', ['1', '3']], ['b', ['2']], ['offer:4', ['4']]]);
  });

  it('désactive les combinaisons absentes ou épuisées et réinitialise les options suivantes', async () => {
    const page = TestBed.runInInjectionContext(() => new PublicProductPage());
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    expect(page.enabled('Taille', 'M')).toBe(false);
    page.choose('Couleur', 'Noir');
    expect(page.enabled('Taille', 'M')).toBe(true);
    expect(page.enabled('Taille', 'L')).toBe(false);
    page.choose('Taille', 'M');
    page.adjustQuantity(1);
    expect(page.total()).toBe(5000);
    page.add();
    expect(TestBed.inject(DirectCartStore).items()).toEqual([{ offerId: 'black-m', quantity: 2 }]);
    expect(page.available()).toBe(1);
    page.adjustQuantity(1);
    expect(page.quantity()).toBe(1);
    page.choose('Couleur', 'Blanc');
    expect(page.selected()).toBeUndefined();
    expect(page.choices()).toEqual({ Couleur: 'Blanc' });
    expect(page.enabled('Taille', 'M')).toBe(false);
  });

  it('exige le choix commercial si deux offres correspondent aux mêmes options', async () => {
    api.publicStore.mockResolvedValue({ offers: [offers[0], { ...offers[0], id: 'second-offer', priceXof: 3000 }] });
    const page = TestBed.runInInjectionContext(() => new PublicProductPage());
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    page.choose('Couleur', 'Noir'); page.choose('Taille', 'M');
    expect(page.selected()).toBeUndefined();
    expect(page.canAdd()).toBe(false);
    page.chooseOffer('second-offer'); page.add();
    expect(TestBed.inject(DirectCartStore).items()).toEqual([{ offerId: 'second-offer', quantity: 1 }]);
  });

  it('ignore une réponse dépassée après le changement de boutique', async () => {
    let resolve!: (value: unknown) => void;
    api.publicStore.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    const page = TestBed.runInInjectionContext(() => new PublicProductPage());
    api.publicStore.mockResolvedValue({ offers: [] });
    params.next(convertToParamMap({ publicIdentifier: 'other', productId: 'product' }));
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    resolve({ offers }); await Promise.resolve();
    expect(page.options()).toEqual([]);
    expect(page.error()).toContain('plus disponible');
    expect(TestBed.inject(DirectCartStore).shopId()).toBe('other');
  });

  it('refuse les quantités non entières ou dépassant les limites sans modifier le panier', () => {
    const direct = TestBed.inject(DirectCartStore);
    expect(direct.add('shop', 'offer', 99)).toBe(true);
    expect(direct.add('shop', 'offer', 2)).toBe(false);
    expect(direct.add('shop', 'offer', 0.5)).toBe(false);
    expect(direct.count()).toBe(99);
    const cart = TestBed.inject(CartStore);
    const group = { publicIdentifier: 'group', orderable: true };
    const offer = { offerId: 'a', active: true, unitPrice: 1, priceRevision: 1, catalog: { usable: true } };
    expect(cart.add(group, offer, 1000000)).toBe(true);
    expect(cart.add(group, offer, 1)).toBe(false);
    expect(cart.count()).toBe(1000000);
  });
});
