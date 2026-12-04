import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BoutiqueContextService } from '../../core/boutique/boutique-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { ShippingInput } from '../../api/generated/models';
import { GroupageStore, GroupageLine } from './groupage.store';
import { GroupageCreationRecovery, GroupageRecoveryError, readGroupageRecovery } from './groupage-creation-recovery';
import { defaultShipping, validShipping } from './shipping-fields';
import { ProductPicker } from './product-picker';
import { GroupageWizardStepper } from './groupage-wizard-stepper';
import { GroupageWizardSummary } from './groupage-wizard-summary';
import { Button } from '../../shared/ui/button';
import { Icon } from '../../shared/ui/icon';
import { Input } from '../../shared/forms/input';
import { ToastService } from '../../shared/feedback/toast.service';
import { money, dateLabel } from '../../shared/utils/display';
import {
  collectionOptions,
  pricingOptions,
  transportOptions,
  optionLabel,
} from './groupage-labels';

@Component({
  selector: 'g-groupage-wizard',
  providers: [GroupageStore],
  imports: [FormsModule, RouterLink, Button, Input, Icon, ProductPicker, GroupageWizardStepper, GroupageWizardSummary],
  templateUrl: './groupage-wizard.page.html',
  styleUrl: './groupage-wizard.page.scss',
})
export class GroupageWizardPage {
  readonly context = inject(BoutiqueContextService);
  readonly store = inject(GroupageStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly browser = inject(DOCUMENT).defaultView;
  readonly recovery = signal<GroupageCreationRecovery | null>(null);
  readonly recoveryBlocked = signal(false);
  private epoch = 0;

  readonly step = signal(1);
  readonly visited = signal(1);
  readonly steps = [
    { title: 'Informations', hint: 'Nom et échéance' },
    { title: 'Livraison', hint: 'Transport et frais' },
    { title: 'Produits', hint: 'Variantes et prix' },
    { title: 'Vérification', hint: 'Avant publication' },
  ];
  readonly error = signal('');
  readonly saving = signal(false);
  title = '';
  description = '';
  closesAt = '';
  readonly shipping = signal<ShippingInput>(defaultShipping());
  readonly lines = signal<GroupageLine[]>([]);
  readonly money = money;
  readonly dateLabel = dateLabel;
  readonly optionLabel = optionLabel;
  readonly transportOptions = transportOptions;
  readonly pricingOptions = pricingOptions;
  readonly collectionOptions = collectionOptions;
  constructor() {
    effect(() => {
      this.context.selectedId(); this.auth.generation();
      untracked(() => {
        ++this.epoch; this.store.reset(); this.step.set(1); this.visited.set(1);
        this.title = ''; this.description = ''; this.closesAt = '';
        this.shipping.set(defaultShipping()); this.lines.set([]); this.error.set(''); this.saving.set(false);
        this.recovery.set(null); this.recoveryBlocked.set(false);
        this.restoreRecovery();
      });
    });
    inject(DestroyRef).onDestroy(() => { ++this.epoch; });
  }

  private recoveryKey() {
    const scope = this.auth.commandScope(), organization = this.context.selectedId();
    return scope && organization ? `groupia.groupage-create:${scope}:${organization}` : null;
  }
  private restoreRecovery() {
    const key = this.recoveryKey();
    if (!key) return;
    try {
      const raw = this.browser?.sessionStorage.getItem(key);
      if (!raw) return;
      const command = readGroupageRecovery(raw);
      this.recovery.set(command);
      this.title = command.body.title ?? ''; this.description = command.body.description ?? '';
      // The frozen command retains the exact instant; avoid a local datetime conversion on replay.
      this.shipping.set(command.body.shippingTerms ?? defaultShipping());
      this.lines.set(command.lines); this.step.set(4); this.visited.set(4);
    } catch {
      this.recoveryBlocked.set(true);
      this.error.set('La reprise enregistrée est indisponible. Consultez vos groupages avant toute nouvelle création.');
    }
  }

  previewTitle() {
    return this.title.trim() || 'Votre futur groupage';
  }
  readonly progress = computed(() => this.step() * 25);

  excluded() {
    return this.lines().map((l) => l.productVariantId);
  }

  add(line: GroupageLine) {
    if (!this.lines().some((l) => l.productVariantId === line.productVariantId)) {
      this.lines.update((list) => [...list, line]);
      this.error.set('');
    }
  }

  remove(id: string) {
    this.lines.update((list) => list.filter((l) => l.productVariantId !== id));
  }

  date() {
    if (this.recovery()) return this.recovery()!.body.closesAt;
    if (!this.closesAt) return undefined;
    const parsed = new Date(this.closesAt);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : undefined;
  }

  rateLabel() {
    const rate = this.shipping().shippingRate;
    if (rate === undefined || rate === null || !Number.isFinite(rate)) return 'À définir';
    const unit: Record<string, string> = {
      PER_KG: ' / kg',
      PER_CBM: ' / m³',
      PER_ITEM: ' / article',
      FIXED: ' · forfait',
    };
    return money(rate) + (unit[this.shipping().shippingPricingMethod ?? ''] ?? '');
  }

  patchShipping(change: Partial<ShippingInput>) {
    this.shipping.update((value) => {
      const next = { ...value, ...change };
      if (next.shippingPricingMethod !== 'PER_KG') delete next.volumetricDivisor;
      return next;
    });
    this.error.set('');
  }

  private validateInformation() {
    const name = this.title.trim();
    if (!name || name.length > 160 || this.description.length > 5000) {
      return 'Indiquez un nom de groupage valide (160 caractères maximum).';
    }
    if (
      this.closesAt &&
      (!Number.isFinite(new Date(this.closesAt).getTime()) ||
        new Date(this.closesAt).getTime() <= Date.now())
    ) {
      return 'La date de clôture doit être dans le futur.';
    }
    return '';
  }

  private validateShipping() {
    return validShipping(this.shipping())
      ? ''
      : 'Renseignez des conditions et un tarif de livraison valides.';
  }

  private validateBefore(target: number) {
    if (target >= 2) {
      const infoError = this.validateInformation();
      if (infoError) return { step: 1, message: infoError };
    }
    if (target >= 3) {
      const shippingError = this.validateShipping();
      if (shippingError) return { step: 2, message: shippingError };
    }
    return null;
  }

  navigateTo(target: number) {
    if (this.saving() || this.recovery() || this.recoveryBlocked() || target < 1 || target > 4 || target > this.visited()) return;
    const invalid = target > this.step() ? this.validateBefore(target) : null;
    if (invalid) {
      this.step.set(invalid.step);
      this.error.set(invalid.message);
      return;
    }
    this.error.set('');
    this.step.set(target);
  }

  next() {
    if (this.saving() || this.recovery() || this.recoveryBlocked()) return;
    const target = Math.min(4, this.step() + 1);
    const invalid = this.validateBefore(target);
    if (invalid) {
      this.step.set(invalid.step);
      this.error.set(invalid.message);
      return;
    }
    this.error.set('');
    this.step.set(target);
    this.visited.update((value) => Math.max(value, target));
  }

  async save(publish: boolean) {
    const organizationId = this.context.selectedId();
    if (!organizationId || this.saving() || this.recoveryBlocked()) return;
    const epoch = this.epoch, generation = this.auth.generation();
    const active = () => epoch === this.epoch && generation === this.auth.generation()
      && organizationId === this.context.selectedId();

    const invalid = this.recovery() ? null : this.validateBefore(4);
    if (invalid) {
      this.step.set(invalid.step);
      this.error.set(invalid.message);
      return;
    }
    if (publish && !this.lines().length) {
      this.step.set(3);
      this.error.set('Ajoutez au moins une variante pour publier ce groupage.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    try {
      let command = this.recovery();
      const storageKey = this.recoveryKey();
      if (!storageKey || !this.browser) throw new GroupageRecoveryError('La reprise sécurisée de cette création est indisponible.');
      if (!command) {
        command = { key: crypto.randomUUID(), body: {
          title: this.title.trim(),
          description: this.description.trim() || undefined,
          closesAt: this.date(),
          shippingTerms: this.shipping(),
        }, lines: structuredClone(this.lines()), publish };
        // Write before sending, so a reload after a lost response retains the same key AND body.
        const raw = JSON.stringify(command);
        readGroupageRecovery(raw);
        try { this.browser.sessionStorage.setItem(storageKey, raw); }
        catch { throw new GroupageRecoveryError('Le navigateur ne peut pas conserver la reprise. Aucun groupage n’a été envoyé. Autorisez le stockage de session puis réessayez.'); }
        this.recovery.set(command);
      }
      // Replay returns the current campaign, including any offers/opening already committed.
      await this.store.create(organizationId, command.body, command.key);
      if (!active()) return;
      if (this.store.current()?.status === 'DRAFT') {
      for (const line of command.lines) {
        if (!this.store.current()?.offers?.some((o) => o.productVariantId === line.productVariantId)) {
          await this.store.add(organizationId, line);
          if (!active()) return;
        }
      }
      if (command.publish) {
        const offers = this.store.current()?.offers ?? [];
        if (offers.length !== command.lines.length || command.lines.some(line => !offers.some(offer =>
          offer.productVariantId === line.productVariantId && offer.unitPrice === line.unitPrice && offer.active))) {
          throw new GroupageRecoveryError('Le brouillon a été modifié. Ouvrez-le pour vérifier les offres avant publication.');
        }
        await this.store.open(organizationId);
      }
      }
      if (!active()) return;
      const result = this.store.current()!;
      // If local cleanup fails, retaining the receipt is safe: replay cannot create a second campaign.
      try { this.browser.sessionStorage.removeItem(storageKey); } catch { /* Keep the recoverable receipt. */ }
      this.recovery.set(null);
      this.toast.show(
        result.status === 'OPEN' ? 'Votre groupage est en ligne 🎉' : result.status === 'DRAFT' ? 'Brouillon enregistré.' : 'Groupage retrouvé dans son état actuel.',
      );
      await this.router.navigate(['/app/groupages', result.id], {
        queryParams: result.status === 'OPEN' ? { published: '1' } : {},
      });
    } catch (e) {
      if (!active()) return;
      const message = e instanceof GroupageRecoveryError ? e.message : apiMessage(e);
      this.error.set(message);
      this.toast.show(message, 'error');
    } finally {
      if (active()) this.saving.set(false);
    }
  }
}
