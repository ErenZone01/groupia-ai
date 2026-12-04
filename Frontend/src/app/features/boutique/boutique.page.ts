import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { Button } from '../../shared/ui/button';
import { Icon } from '../../shared/ui/icon';
import { Select } from '../../shared/forms/select';
import { Router, RouterLink } from '@angular/router';
import { statusLabel } from '../../shared/utils/display';
import { DirectSalesApi, DirectStorefront } from '../direct-sales/direct-sales.api';

@Component({
  selector: 'g-boutique-page', imports: [Button, Icon, Select, RouterLink],
  templateUrl: './boutique.page.html', styleUrl: '../account/account.page.scss',
})
export class BoutiquePage {
  readonly context = inject(BoutiqueContextService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(DirectSalesApi);
  private readonly browser = inject(DOCUMENT).defaultView;
  readonly statusLabel = statusLabel;
  readonly store = signal<DirectStorefront | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly notice = signal('');
  readonly publicLink = computed(() => this.store()?.publicIdentifier && this.browser
    ? this.browser.location.origin + '/v/' + encodeURIComponent(this.store()!.publicIdentifier!) : '');
  readonly published = computed(() => this.store()?.offers.filter(offer => offer.published && offer.usable).length ?? 0);
  private epoch = 0;
  constructor() {
    inject(DestroyRef).onDestroy(() => { ++this.epoch; });
    effect(() => {
      const id = this.context.selectedId();
      this.auth.generation();
      untracked(() => {
        ++this.epoch; this.store.set(null); this.notice.set(''); this.failed.set(false);
        if (id && this.auth.signedIn()) void this.reload();
        else this.loading.set(false);
      });
    });
  }
  async reload() {
    const id = this.context.selectedId(), generation = this.auth.generation(), epoch = ++this.epoch;
    if (!id) return;
    const current = () => epoch === this.epoch && id === this.context.selectedId() && generation === this.auth.generation();
    this.loading.set(true); this.failed.set(false);
    try { const store = await this.api.manager(id); if (current()) this.store.set(store); }
    catch { if (current()) this.failed.set(true); }
    finally { if (current()) this.loading.set(false); }
  }
  select(id: string) {
    this.context.select(id);
    void this.router.navigateByUrl('/app/accueil');
  }
  async copy() {
    const link = this.publicLink(), epoch = this.epoch, generation = this.auth.generation();
    if (!link) return;
    let notice = 'Lien copié.';
    try {
      if (!this.browser?.navigator.clipboard) throw new Error('Unavailable');
      await this.browser.navigator.clipboard.writeText(link);
    } catch { notice = 'Copie indisponible : sélectionnez le lien affiché.'; }
    if (epoch === this.epoch && generation === this.auth.generation()) this.notice.set(notice);
  }
}
