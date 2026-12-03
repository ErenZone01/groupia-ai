import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth/auth.service';
import { DirectBatchPublisher } from './direct-batch-publisher';
import { DirectSalesApi } from './direct-sales.api';

describe('Publication directe par lot', () => {
  let batch: ReturnType<typeof vi.fn>;
  const result = { publicIdentifier: 'public', currency: 'XOF', offers: [] };
  beforeEach(() => {
    sessionStorage.clear();
    batch = vi.fn(async () => result);
    TestBed.configureTestingModule({ providers: [
      { provide: DirectSalesApi, useValue: { batch } },
      { provide: AuthService, useValue: { generation: signal(0), commandScope: signal('session-a') } },
    ] });
  });
  function setup() {
    const fixture = TestBed.createComponent(DirectBatchPublisher);
    fixture.componentRef.setInput('organizationId', 'shop-a'); fixture.detectChanges();
    const component = fixture.componentInstance;
    component.toggle('variant-a', 'Chemise · M', true);
    component.patch('variant-a', { price: 1500, mode: 'LIMITED', available: 2 });
    component.reviewing.set(true);
    return { fixture, component };
  }
  it('exige un choix de stock explicite et un récapitulatif avant tout envoi', async () => {
    const { component } = setup();
    component.patch('variant-a', { mode: '' }); component.reviewing.set(true);
    await component.submit(true); expect(batch).not.toHaveBeenCalled();
    component.patch('variant-a', { mode: 'UNLIMITED' });
    await component.submit(true); expect(batch).not.toHaveBeenCalled();
    component.reviewing.set(true); await component.submit(true);
    expect(batch.mock.calls[0][2].offers[0].available).toBeNull();
  });
  it('reprend une réponse perdue après remontage avec la même clé et le même contenu', async () => {
    batch.mockRejectedValueOnce(new Error('network'));
    const first = setup();
    await first.component.submit(true);
    const args = batch.mock.calls[0];
    first.fixture.destroy();
    const fixture = TestBed.createComponent(DirectBatchPublisher);
    fixture.componentRef.setInput('organizationId', 'shop-a'); fixture.detectChanges();
    expect(fixture.componentInstance.pending()?.key).toBe(args[1]);
    await fixture.componentInstance.submit(false);
    expect(batch.mock.calls[1]).toEqual(args);
    expect(sessionStorage.length).toBe(0);
  });
  it('ignore une réponse tardive après changement de boutique et conserve la reprise originale', async () => {
    let resolve!: (value: unknown) => void;
    batch.mockImplementation(() => new Promise(r => { resolve = r; }));
    const { fixture, component } = setup();
    const changed = vi.fn(); component.changed.subscribe(changed);
    const flight = component.submit(true);
    fixture.componentRef.setInput('organizationId', 'shop-b'); fixture.detectChanges();
    resolve(result); await flight;
    expect(changed).not.toHaveBeenCalled();
    expect(component.pending()).toBeNull();
    expect(sessionStorage.getItem('groupia.direct-batch:session-a:shop-a')).not.toBeNull();
  });
  it('autorise la correction après rejet certain sans conserver une reprise ambiguë', async () => {
    batch.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { message: 'Variante indisponible.' } }));
    const { component } = setup();
    await component.submit(true);
    expect(component.pending()).toBeNull(); expect(component.reviewing()).toBe(false);
    expect(component.selected()).toHaveLength(1);
    expect(sessionStorage.length).toBe(0);
  });
});
