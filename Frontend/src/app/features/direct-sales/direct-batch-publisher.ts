import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProductView } from '../../api/generated/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { Button } from '../../shared/ui/button';
import { money, variantLabel } from '../../shared/utils/display';
import { DirectBatchCommand, DirectOffer, DirectSalesApi, DirectStorefront } from './direct-sales.api';

interface Selection { id: string; label: string; price: number | null; mode: '' | 'LIMITED' | 'UNLIMITED'; available: number | null }
interface PendingBatch { key: string; command: DirectBatchCommand }

@Component({
  selector: 'g-direct-batch-publisher',
  imports: [FormsModule, Button],
  templateUrl: './direct-batch-publisher.html',
  styleUrl: './direct-batch-publisher.scss',
})
export class DirectBatchPublisher {
  readonly organizationId = input.required<string>();
  readonly products = input<ProductView[]>([]);
  readonly offers = input<DirectOffer[]>([]);
  readonly disabled = input(false);
  readonly changed = output<DirectStorefront>();
  readonly working = output<boolean>();
  readonly recoverable = output<void>();
  private readonly api = inject(DirectSalesApi);
  private readonly auth = inject(AuthService);
  private readonly browser = inject(DOCUMENT).defaultView;
  readonly selected = signal<Selection[]>([]);
  readonly pending = signal<PendingBatch | null>(null);
  readonly reviewing = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly variantLabel = variantLabel;
  readonly money = money;
  commonPrice: number | null = null;
  private epoch = 0;
  private storageKey = '';
  readonly existing = computed(() => new Set(this.offers().map(o => o.variantId)));
  readonly valid = computed(() => this.selected().length > 0 && this.selected().length <= 100
    && this.selected().every(row => Number.isSafeInteger(row.price) && row.price! > 0 && row.price! <= 999999999999
      && (row.mode === 'UNLIMITED' || (row.mode === 'LIMITED' && Number.isSafeInteger(row.available)
        && row.available! >= 0 && row.available! <= 1000000000))));
  constructor() {
    effect(() => {
      const org = this.organizationId(), scope = this.auth.commandScope();
      this.auth.generation();
      untracked(() => {
        ++this.epoch;
        this.storageKey = scope ? `groupia.direct-batch:${scope}:${org}` : '';
        this.selected.set([]); this.pending.set(null); this.reviewing.set(false);
        this.busy.set(false); this.error.set(''); this.notice.set('');
        try {
          const raw = this.storageKey && this.browser?.sessionStorage.getItem(this.storageKey);
          if (raw) {
            const saved = JSON.parse(raw) as PendingBatch;
            if (typeof saved.key !== 'string' || !Array.isArray(saved.command?.offers)
              || saved.command.offers.length < 1 || saved.command.offers.length > 100
              || typeof saved.command.published !== 'boolean') throw new Error('invalid');
            this.pending.set(saved);
            this.recoverable.emit();
          }
        } catch { this.error.set('La reprise enregistrée est illisible. Rechargez les offres avant de créer un nouveau lot.'); }
      });
    });
    inject(DestroyRef).onDestroy(() => { ++this.epoch; });
  }
  isSelected(id: string) { return this.selected().some(row => row.id === id); }
  toggle(id: string, label: string, checked: boolean) {
    if (this.busy() || this.pending() || this.reviewing()) return;
    this.selected.update(rows => checked ? [...rows.filter(row => row.id !== id),
      { id, label, price: this.commonPrice, mode: '', available: null }] : rows.filter(row => row.id !== id));
  }
  patch(id: string, patch: Partial<Selection>) {
    if (this.busy() || this.pending()) return;
    this.selected.update(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row));
    this.reviewing.set(false);
  }
  applyPrice() {
    if (this.busy() || this.pending()) return;
    this.selected.update(rows => rows.map(row => ({ ...row, price: this.commonPrice })));
    this.reviewing.set(false);
  }
  async submit(published: boolean) {
    if (this.busy() || this.disabled()) return;
    const org = this.organizationId(), epoch = this.epoch;
    let pending = this.pending();
    if (!pending) {
      if (!this.valid() || !this.reviewing()) return;
      pending = { key: crypto.randomUUID(), command: { published, offers: this.selected().map(row => ({
        variantId: row.id, priceXof: row.price!, stockMode: row.mode as 'LIMITED' | 'UNLIMITED',
        available: row.mode === 'LIMITED' ? row.available : null,
      })) } };
      try {
        if (!this.storageKey || !this.browser) throw new Error('storage unavailable');
        this.browser.sessionStorage.setItem(this.storageKey, JSON.stringify(pending));
      } catch { this.error.set('Activez le stockage de session pour sécuriser la reprise de cette publication. Aucun envoi effectué.'); return; }
      this.pending.set(pending);
    }
    this.busy.set(true); this.working.emit(true); this.error.set(''); this.notice.set('');
    try {
      const result = await this.api.batch(org, pending.key, pending.command);
      if (epoch !== this.epoch) return;
      this.changed.emit(result);
      this.notice.set(`${pending.command.offers.length} offre(s) enregistrée(s). Les statuts ci-dessous reflètent leur état actuel.`);
      this.clearPending(); this.selected.set([]); this.reviewing.set(false);
    } catch (error) {
      if (epoch !== this.epoch) return;
      // Only explicit rejection is conclusive. Network/5xx keep exactly the same command and key.
      if (error instanceof HttpErrorResponse && [400, 403, 404, 409, 422].includes(error.status)) {
        this.clearPending(); this.reviewing.set(false);
        this.error.set(apiMessage(error));
      } else this.error.set('Réponse non reçue. Reprenez ce même lot pour vérifier son résultat sans créer de doublon.');
    } finally { if (epoch === this.epoch) { this.busy.set(false); this.working.emit(false); } }
  }
  private clearPending() {
    try { this.browser?.sessionStorage.removeItem(this.storageKey); } catch { /* Safe replay remains possible. */ }
    this.pending.set(null);
  }
}
