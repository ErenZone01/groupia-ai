import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { apiMessage } from '../../core/http/api-error';
import { Button } from '../../shared/ui/button';
import { DirectDeliveryMode, DirectDeliveryPolicy, DirectShippingSettings, DirectSalesApi } from './direct-sales.api';
import { SENEGAL_REGIONS } from '../checkout/senegal-localities';

@Component({
  selector: 'g-delivery-settings', imports: [FormsModule, Button, RouterLink],
  templateUrl: './delivery-settings.html', styleUrl: './delivery-settings.scss',
})
export class DeliverySettings {
  private readonly api = inject(DirectSalesApi);
  private readonly auth = inject(AuthService);
  readonly context = inject(BoutiqueContextService);
  readonly deliveryPolicy = signal<DirectDeliveryPolicy | null>(null);
  readonly shippingSettings = signal<DirectShippingSettings | null>(null);
  readonly deliveryRegions = SENEGAL_REGIONS.map(region => region.name);
  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly missing = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  deliveryMode: DirectDeliveryMode = 'ALL';
  deliverySelected: string[] = [];
  shippingInputs: Record<string, string> = {};
  private request = 0;
  constructor() {
    inject(DestroyRef).onDestroy(() => { ++this.request; });
    effect(() => {
      const id = this.context.selectedId();
      this.auth.generation();
      untracked(() => {
        ++this.request;
        this.deliveryPolicy.set(null); this.shippingSettings.set(null);
        this.shippingInputs = {}; this.deliverySelected = []; this.deliveryMode = 'ALL';
        this.busy.set(false); this.notice.set(''); this.error.set(''); this.missing.set(false);
        if (id && this.auth.signedIn()) void this.reload();
        else this.loading.set(false);
      });
    });
  }
  private current(id: string, seq: number, generation: number) {
    return id === this.context.selectedId() && seq === this.request && generation === this.auth.generation();
  }
  async reload() {
    const id = this.context.selectedId();
    if (!id || this.busy()) return;
    const seq = ++this.request, generation = this.auth.generation();
    this.loading.set(true); this.error.set(''); this.notice.set(''); this.missing.set(false);
    try {
      const [policy, fees] = await Promise.all([this.api.deliveryPolicy(id), this.api.shippingFees(id)]);
      if (!this.current(id, seq, generation)) return;
      this.setDeliveryPolicy(policy); this.setShippingSettings(fees);
    } catch (error) {
      if (this.current(id, seq, generation)) {
        this.error.set(apiMessage(error));
        this.missing.set(error instanceof HttpErrorResponse && error.status === 404);
      }
    } finally {
      if (this.current(id, seq, generation)) this.loading.set(false);
    }
  }
  private setDeliveryPolicy(policy: DirectDeliveryPolicy) {
    this.deliveryPolicy.set(policy);
    this.deliveryMode = policy.mode;
    this.deliverySelected = [...policy.allowedRegions];
  }

  toggleDeliveryRegion(region: string, checked: boolean) {
    this.deliverySelected = checked
      ? [...new Set([...this.deliverySelected, region])]
      : this.deliverySelected.filter((name) => name !== region);
  }

  async saveDeliveryPolicy() {
    const id = this.context.selectedId();
    const old = this.deliveryPolicy();
    if (!id || !old || this.busy()
      || (this.deliveryMode === 'SELECTED' && !this.deliverySelected.length)) return;
    const seq = this.request, generation = this.auth.generation();
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const policy = await this.api.updateDeliveryPolicy(id, {
        mode: this.deliveryMode,
        allowedRegions: this.deliveryMode === 'SELECTED' ? this.deliverySelected : [],
        version: old.version,
      });
      if (this.current(id, seq, generation)) {
        this.setDeliveryPolicy(policy);
        this.notice.set('Zones de livraison enregistrées.');
      }
    } catch (error) {
      if (this.current(id, seq, generation)) this.error.set(apiMessage(error));
    } finally {
      if (this.current(id, seq, generation)) this.busy.set(false);
    }
  }

  private setShippingSettings(settings: DirectShippingSettings) {
    this.shippingSettings.set(settings);
    this.shippingInputs = Object.fromEntries(
      Object.entries(settings.regionFeesXof).map(([region, fee]) => [region, String(fee)]),
    );
  }

  setShippingInput(region: string, raw: string | number | null) {
    this.shippingInputs = { ...this.shippingInputs, [region]: raw === null ? '' : String(raw) };
  }

  get shippingRegions(): string[] {
    return this.deliveryMode === 'SELECTED' ? this.deliverySelected : this.deliveryRegions;
  }

  async saveShippingFees() {
    const id = this.context.selectedId();
    const previous = this.shippingSettings();
    if (!id || !previous || this.busy()) return;
    const proposed: Record<string, number> = {};
    for (const [region, raw] of Object.entries(this.shippingInputs)) {
      if (!this.deliveryRegions.includes(region)) return;
      if (raw.trim() === '') continue;
      const value = Number(raw);
      if (!Number.isSafeInteger(value) || value < 0 || value > 100000) {
        this.error.set('Indiquez un montant entier entre 0 et 100 000 F CFA.');
        return;
      }
      proposed[region] = value;
    }
    const seq = this.request, generation = this.auth.generation();
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const next = await this.api.updateShippingFees(id, {
        regionFeesXof: proposed, version: previous.version,
      });
      if (this.current(id, seq, generation)) {
        this.setShippingSettings(next);
        this.notice.set('Frais de livraison enregistrés.');
      }
    } catch (error) {
      if (this.current(id, seq, generation)) this.error.set(apiMessage(error));
    } finally {
      if (this.current(id, seq, generation)) this.busy.set(false);
    }
  }

}
