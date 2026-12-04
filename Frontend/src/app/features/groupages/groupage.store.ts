import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { CampaignView, CreateCampaign, OfferView, ShippingInput } from '../../api/generated/models';
import { GroupiaApi } from '../../api/groupia-api';
import { HttpErrorResponse } from '@angular/common/http';
import { versionConflict } from '../../core/http/api-error';
import { AuthService } from '../../core/auth/auth.service';
export interface GroupageLine {
  productVariantId: string;
  name: string;
  variant: string;
  unitPrice: number;
  commercialLabel?: string;
}
@Injectable()
export class GroupageStore {
  private readonly api = inject(GroupiaApi);
  private readonly auth = inject(AuthService);
  readonly current = signal<CampaignView | null>(null);
  readonly busy = signal(false);
  readonly stale = signal(false);
  private sequence = 0;
  private epoch = 0;
  private organization = '';
  constructor() { inject(DestroyRef).onDestroy(() => this.reset()); }
  reset() {
    ++this.epoch; ++this.sequence; this.organization = '';
    this.current.set(null); this.busy.set(false); this.stale.set(false);
  }
  private scope(organizationId: string) {
    if (this.organization !== organizationId) { this.reset(); this.organization = organizationId; }
  }
  async load(organizationId: string, id: string) {
    this.scope(organizationId);
    const seq = ++this.sequence;
    const generation = this.auth.generation();
    const result = await this.api.campaign(organizationId, id);
    if (seq === this.sequence && generation === this.auth.generation()) {
      this.current.set(result);
      this.stale.set(false);
    }
    return result;
  }
  async create(organizationId: string, body: CreateCampaign, key?: string) {
    this.scope(organizationId);
    return this.mutate(organizationId, () => this.api.createCampaign(organizationId, body, key));
  }
  async add(organizationId: string, line: GroupageLine) {
    const c = this.requireCurrent();
    return this.mutate(organizationId, () =>
      this.api.addOffer(organizationId, c.id!, {
        campaignVersion: this.version(c.version),
        productVariantId: line.productVariantId,
        unitPrice: line.unitPrice,
        commercialLabel: line.commercialLabel,
      }),
    );
  }
  async updatePrice(
    organizationId: string,
    offer: OfferView,
    unitPrice: number,
    commercialLabel?: string,
  ) {
    const c = this.requireCurrent();
    return this.mutate(organizationId, () =>
      this.api.updateOffer(organizationId, c.id!, offer.id!, {
        campaignVersion: this.version(c.version),
        version: this.version(offer.version),
        unitPrice,
        commercialLabel,
      }),
    );
  }
  async open(organizationId: string) {
    const c = this.requireCurrent();
    return this.mutate(organizationId, () =>
      this.api.openCampaign(organizationId, c.id!, { version: this.version(c.version) }),
    );
  }
  async close(organizationId: string) {
    const c = this.requireCurrent();
    return this.mutate(organizationId, () =>
      this.api.closeCampaign(organizationId, c.id!, { version: this.version(c.version) }),
    );
  }
  async settings(
    organizationId: string,
    title: string,
    description: string,
    closesAt: string | undefined,
    shippingTerms: ShippingInput,
  ) {
    const c = this.requireCurrent();
    return this.mutate(organizationId, () =>
      this.api.updateCampaign(organizationId, c.id!, {
        version: this.version(c.version),
        title,
        description,
        closesAt,
        shippingTerms,
      }),
    );
  }
  private version(value?: number) {
    if (!Number.isSafeInteger(value) || value! < 0) throw new Error('Invalid version');
    return value!;
  }
  private requireCurrent() {
    const value = this.current();
    if (!value?.id || this.stale()) throw new Error('Reload required');
    return value;
  }
  private async mutate(organizationId: string, operation: () => Promise<CampaignView>) {
    if (this.organization !== organizationId) throw new Error('Rechargez le groupage de cette boutique.');
    if (this.busy()) throw new Error('Operation in progress');
    const epoch = this.epoch, generation = this.auth.generation();
    const current = () => epoch === this.epoch && generation === this.auth.generation();
    ++this.sequence;
    this.busy.set(true);
    try {
      const result = await operation();
      if (!current()) throw new Error('La boutique ou la session a changé.');
      this.current.set(result);
      this.stale.set(false);
      return result;
    } catch (error) {
      if (
        current() && this.current()?.id &&
        (versionConflict(error) ||
          (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500)))
      ) {
        this.stale.set(true);
        try {
          await this.load(organizationId, this.current()!.id!);
        } catch {
          /* Preserve the original conflict if refreshing the server state also fails. */
        }
      }
      throw error;
    } finally {
      if (current()) this.busy.set(false);
    }
  }
}
