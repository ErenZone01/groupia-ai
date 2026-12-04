import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { GroupiaApi } from '../../api/groupia-api';
import { AuthService } from '../../core/auth/auth.service';
import { CatalogSearchPage } from '../../api/generated/models';
import { CatalogStore } from './catalog.store';

describe('catalogue server page lifecycle', () => {
  const generation = signal(0);
  const searchProducts = vi.fn();
  let store: CatalogStore;
  beforeEach(() => {
    generation.set(0); searchProducts.mockReset();
    TestBed.configureTestingModule({ providers: [CatalogStore,
      { provide: GroupiaApi, useValue: { searchProducts } },
      { provide: AuthService, useValue: { generation } },
    ] });
    store = TestBed.inject(CatalogStore);
  });
  it('ignores a late response after search changes or logout', async () => {
    let resolve!: (page: CatalogSearchPage) => void;
    searchProducts.mockImplementationOnce(() => new Promise<CatalogSearchPage>(r => resolve = r));
    const old = store.load('shop', 0, 'ancien');
    store.clear();
    searchProducts.mockResolvedValueOnce({ items: [{ id: 'new' }], allCount: 1, totalElements: 1 });
    await store.load('shop', 0, 'nouveau');
    resolve({ items: [{ id: 'old' }], allCount: 99 }); await old;
    expect(store.products().map(p => p.id)).toEqual(['new']);
    expect(store.counts().all).toBe(1);
    searchProducts.mockImplementationOnce(() => new Promise<CatalogSearchPage>(r => resolve = r));
    const pending = store.load('other');
    generation.update(n => n + 1); store.clear();
    resolve({ items: [{ id: 'private' }] }); await pending;
    expect(store.products()).toEqual([]);
    expect(store.loading()).toBe(false);
  });
  it('returns to the last server page when a mutation removes its last item', async () => {
    searchProducts.mockResolvedValueOnce({ items: [], page: 2, totalPages: 2, totalElements: 40 });
    searchProducts.mockResolvedValueOnce({ items: [{ id: 'last' }], page: 1, totalPages: 2, totalElements: 40 });
    await store.load('shop', 2, 'chemise', 'ACTIVE', 'NAME');
    expect(searchProducts).toHaveBeenLastCalledWith('shop', 1, 'chemise', 'ACTIVE', 'NAME');
    expect(store.page()).toBe(1);
    expect(store.products()[0].id).toBe('last');
    expect(store.loading()).toBe(false);
  });
});
