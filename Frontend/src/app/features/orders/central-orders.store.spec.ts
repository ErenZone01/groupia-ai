import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { CentralOrdersControllerService } from '../../api/generated/services';
import { CentralOrderPage } from '../../api/generated/models';
import { ProductMediaApi } from '../catalog/product-media.api';
import { AuthService } from '../../core/auth/auth.service';
import { CentralOrdersStore } from './central-orders.store';
import { centralPaymentLabel, centralReturnQuery } from './central-order-labels';
import { convertToParamMap } from '@angular/router';

describe('Commandes centrales : confidentialité et preuves', () => {
  const generation = signal(1), centralOrders = vi.fn(), batch = vi.fn();
  let store: CentralOrdersStore;
  beforeEach(() => {
    generation.set(1); centralOrders.mockReset(); batch.mockReset().mockResolvedValue([]);
    TestBed.configureTestingModule({ providers: [CentralOrdersStore,
      { provide: AuthService, useValue: { generation } },
      { provide: CentralOrdersControllerService, useValue: { centralOrders } },
      { provide: ProductMediaApi, useValue: { batch } },
    ] });
    store = TestBed.inject(CentralOrdersStore);
  });
  it('ignore une ancienne recherche et une réponse après déconnexion', async () => {
    const old = new Subject<CentralOrderPage>(); centralOrders.mockReturnValueOnce(old);
    const pending = store.load({organizationId:'old'});
    centralOrders.mockReturnValueOnce(of({items:[{id:'new',type:'DIRECT',amount:1000}]}));
    await store.load({organizationId:'new'});
    old.next({items:[{id:'old'}]}); await pending;
    expect(store.data()?.items?.[0].id).toBe('new');
    const stale = new Subject<CentralOrderPage>(); centralOrders.mockReturnValueOnce(stale);
    const logout = store.load({organizationId:'new'});
    generation.update(value=>value+1); store.clear();
    stale.next({items:[{id:'private'}]}); await logout;
    expect(store.data()).toBeNull(); expect(store.loading()).toBe(false);
  });
  it('charge les miniatures par lot et rejette une réponse média devenue étrangère', async () => {
    let release!: (value: {productId:string}[]) => void;
    batch.mockImplementationOnce(()=>new Promise(resolve=>release=resolve));
    centralOrders.mockReturnValueOnce(of({items:[{id:'same',type:'DIRECT',previewProductIds:['p']},{id:'same',type:'GROUPING',previewProductIds:['p','q']}]}));
    await store.load({organizationId:'shop'});
    expect(store.data()?.items).toHaveLength(2);
    expect(batch).toHaveBeenCalledExactlyOnceWith('shop',['p','q']);
    store.clear(); release([{productId:'p'}]); await Promise.resolve();
    expect(store.media()).toEqual({});
  });
  it('ne montre pas un montant arrondi par la représentation JavaScript', async () => {
    centralOrders.mockReturnValueOnce(of({items:[{amount:Number.MAX_SAFE_INTEGER+1}]}));
    await store.load({organizationId:'shop'});
    expect(store.data()).toBeNull(); expect(store.error()).not.toBe('');
    expect(centralPaymentLabel(undefined)).toBe('Paiement non renseigné');
    expect(centralPaymentLabel('REVIEW_REQUIRED')).toBe('Paiement à vérifier');
  });
  it('conserve uniquement les filtres de retour connus sans destination arbitraire', () => {
    const query=centralReturnQuery(convertToParamMap({type:'DIRECT',q:'Awa',page:'2',from:'2026-11-01',redirect:'https://other.test',status:'HACK'}));
    expect(query).toMatchObject({type:'DIRECT',q:'Awa',page:2,from:'2026-11-01',status:null});
    expect(query).not.toHaveProperty('redirect');
  });
});
