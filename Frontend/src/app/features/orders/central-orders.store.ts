import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { CentralOrdersControllerService } from '../../api/generated/services';
import { CentralOrderPage, ProductMediaSummary } from '../../api/generated/models';
import { CentralOrders$Params } from '../../api/generated/fn/central-orders-controller/central-orders';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { ProductMediaApi } from '../catalog/product-media.api';
@Injectable()
export class CentralOrdersStore {
  private readonly api = inject(CentralOrdersControllerService);
  private readonly auth = inject(AuthService);
  private readonly mediaApi = inject(ProductMediaApi);
  readonly data = signal<CentralOrderPage | null>(null);
  readonly media = signal<Record<string, ProductMediaSummary>>({});
  readonly loading = signal(false);
  readonly error = signal('');
  private sequence = 0;
  clear(pending = false) {
    this.sequence++;
    this.data.set(null); this.media.set({}); this.error.set(''); this.loading.set(pending);
  }
  async load(params: CentralOrders$Params) {
    this.clear(true);
    const sequence = this.sequence, generation = this.auth.generation();
    const current = () => sequence === this.sequence && generation === this.auth.generation();
    try {
      const data = await firstValueFrom(this.api.centralOrders(params).pipe(timeout(15000)));
      if (!current()) return;
      if ((data.items ?? []).some(row => [row.amount, row.goodsSubtotal].some(amount => amount != null && !Number.isSafeInteger(amount)))) throw new Error('Montant non représentable');
      this.data.set(data);
      const ids = [...new Set((data.items ?? []).flatMap(row => row.previewProductIds ?? []))];
      // One bounded batch for all visible product thumbnails; no per-order detail request.
      if (ids.length) void this.mediaApi.batch(params.organizationId, ids).then(images => {
        if (current()) this.media.set(Object.fromEntries(images.filter(item => ids.includes(item.productId ?? '')).map(item => [item.productId!, item])));
      }).catch(() => undefined);
    } catch (error) {
      if (current()) this.error.set(apiMessage(error));
    } finally {
      if (current()) this.loading.set(false);
    }
  }
}
