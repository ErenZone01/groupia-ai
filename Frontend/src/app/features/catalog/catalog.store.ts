import { inject, Injectable, signal } from '@angular/core';
import { ProductView } from '../../api/generated/models';
import { GroupiaApi } from '../../api/groupia-api';
import { apiMessage } from '../../core/http/api-error';
import { AuthService } from '../../core/auth/auth.service';
@Injectable()
export class CatalogStore {
  private readonly api = inject(GroupiaApi);
  private readonly auth = inject(AuthService);
  readonly products = signal<ProductView[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly counts = signal({ all: 0, active: 0, archived: 0 });
  private request = 0;
  clear() {
    this.request++;
    this.products.set([]);
    this.loading.set(false);
    this.error.set('');
    this.page.set(0);
    this.totalPages.set(0);
    this.totalElements.set(0);
    this.counts.set({ all: 0, active: 0, archived: 0 });
  }
  async load(organizationId: string, page = 0, query = '', status?: string, sort = 'RECENT') {
    const request = ++this.request;
    const generation = this.auth.generation();
    const current = () => request === this.request && generation === this.auth.generation();
    this.loading.set(true);
    this.error.set('');
    this.products.set([]);
    try {
      const result = await this.api.searchProducts(organizationId, page, query, status, sort);
      if (!current()) return;
      if (page > 0 && page >= (result.totalPages ?? 0)) {
        await this.load(organizationId, Math.max(0, (result.totalPages ?? 1) - 1), query, status, sort);
        return;
      }
      this.products.set(result.items ?? []);
      this.page.set(result.page ?? page);
      this.totalPages.set(result.totalPages ?? 0);
      this.totalElements.set(result.totalElements ?? 0);
      this.counts.set({ all: result.allCount ?? 0, active: result.activeCount ?? 0, archived: result.archivedCount ?? 0 });
    } catch (e) {
      if (current()) this.error.set(apiMessage(e));
    } finally {
      if (current()) this.loading.set(false);
    }
  }
}
