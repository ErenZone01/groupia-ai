import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GroupiaApi } from '../../api/groupia-api';
import { ProductView, ProductVariantView, VariantInput } from '../../api/generated/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { Button } from '../../shared/ui/button';
import { Input } from '../../shared/forms/input';
import { Select } from '../../shared/forms/select';
import { variantLabel } from '../../shared/utils/display';

@Component({
  selector: 'g-product-variant-manager',
  imports: [FormsModule, Button, Input, Select],
  template: `
    <h3>Variantes existantes</h3>
    <p class="muted">Les références et les commandes passées sont conservées.</p>
    @for (variant of product().variants; track variant.id) {
      <article>
        <strong>{{ label(variant.attributes) }}</strong>
        <span class="muted">{{ variant.active ? 'Active' : 'Inactive' }}</span>
        @if (variant.active) {
          <div class="actions">
            <button gButton variant="secondary" type="button" [disabled]="busy()"
              (click)="edit(variant)">Modifier cette variante</button>
            <button gButton variant="ghost" type="button" [disabled]="busy()"
              (click)="retiring.set(variant); editing.set(null); error.set('')">Désactiver</button>
          </div>
        }
      </article>
    }
    @if (editing(); as variant) {
      <fieldset><legend>Modifier {{ label(variant.attributes) }}</legend>
        @for (attribute of attributes; track attribute.key) {
          <label>{{ attributeName(attribute.key) }}
            <input gInput [ngModelOptions]="{ standalone: true }" [(ngModel)]="attribute.value"
              maxlength="120" [disabled]="busy()" />
          </label>
        }
        <label>SKU (facultatif)<input gInput maxlength="64" [ngModelOptions]="{ standalone: true }"
          [(ngModel)]="sku" [disabled]="busy()" /></label>
        <label>Unité de vente<select gSelect [ngModelOptions]="{ standalone: true }" [(ngModel)]="saleUnit" [disabled]="busy()">
          <option value="UNIT">Unité</option><option value="PAIR">Paire</option>
          <option value="SET">Ensemble</option><option value="PACK">Lot</option>
        </select></label>
        <div class="field-grid">
          <label>Poids estimé par unité (kg)<input gInput type="number" step="any" min="0.000001"
            [ngModelOptions]="{ standalone: true }" [(ngModel)]="weight" [disabled]="busy()" /></label>
          <label>Volume estimé par unité (m³)<input gInput type="number" step="any" min="0.000001"
            [ngModelOptions]="{ standalone: true }" [(ngModel)]="volume" [disabled]="busy()" /></label>
        </div>
        <div class="actions">
          <button gButton type="button" [disabled]="busy()" (click)="save()">Enregistrer la variante</button>
          <button gButton variant="ghost" type="button" [disabled]="busy()" (click)="editing.set(null)">Annuler</button>
        </div>
      </fieldset>
    }
    @if (retiring(); as variant) {
      <section class="confirmation" aria-label="Confirmer la désactivation">
        <h4>Désactiver {{ label(variant.attributes) }} ?</h4>
        <p>Cette variante ne pourra plus être proposée à de nouvelles clientes. Les commandes passées sont conservées.
          Vérifiez les offres directes et les groupages qui l’utilisent.</p>
        <div class="actions">
          <button gButton type="button" [disabled]="busy()" (click)="deactivate()">Confirmer la désactivation</button>
          <button gButton variant="ghost" type="button" [disabled]="busy()" (click)="retiring.set(null)">Annuler</button>
        </div>
      </section>
    }
    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
      <button gButton variant="secondary" type="button" [disabled]="busy()" (click)="refresh()">Actualiser les variantes</button>
    }
  `,
  styles: `
    :host { display:block; border-top:1px solid var(--border); margin-top:var(--s4); padding-top:var(--s4); }
    h3 { font-size:var(--text-base); } article { border-bottom:1px solid var(--border); padding:var(--s3) 0; }
    article>span { margin-left:var(--s2); } .actions { display:flex; flex-wrap:wrap; gap:var(--s2); margin-top:var(--s2); }
    fieldset,.confirmation { min-width:0; margin-top:var(--s3); padding:var(--s3); border:1px solid var(--border); border-radius:var(--radius-md); }
    label { display:grid; gap:var(--s2); margin-top:var(--s2); } .field-grid { margin-top:var(--s2); }
  `,
})
export class ProductVariantManager {
  readonly organizationId = input.required<string>();
  readonly product = input.required<ProductView>();
  readonly changed = output<ProductView>();
  readonly editing = signal<ProductVariantView | null>(null);
  readonly retiring = signal<ProductVariantView | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly label = variantLabel;
  attributeName(key: string) {
    return ({ color: 'Couleur', size: 'Taille', shoesize: 'Pointure', capacity: 'Capacité', material: 'Matière' } as Record<string, string>)[key.toLowerCase()] ?? key;
  }
  private readonly api = inject(GroupiaApi);
  private readonly auth = inject(AuthService);
  attributes: { key: string; value: string }[] = [];
  sku = '';
  saleUnit = 'UNIT';
  weight: number | null = null;
  volume: number | null = null;
  edit(variant: ProductVariantView) {
    this.retiring.set(null); this.error.set(''); this.editing.set(variant);
    this.attributes = Object.entries(variant.attributes ?? {}).map(([key, value]) => ({ key, value }));
    this.sku = variant.sku ?? ''; this.saleUnit = variant.saleUnit ?? 'UNIT';
    this.weight = variant.estimatedUnitWeightKg ?? null;
    this.volume = variant.estimatedUnitVolumeM3 ?? null;
  }
  async save() {
    const id = this.editing()?.id;
    if (!id || this.busy()) return;
    if (this.attributes.some(a => !a.value.trim()) ||
        [this.weight, this.volume].some(v => v !== null && (!Number.isFinite(v) || v <= 0))) {
      this.error.set('Renseignez les valeurs d’option et des estimations strictement positives.'); return;
    }
    const variant: VariantInput = { attributes: Object.fromEntries(this.attributes.map(a => [a.key, a.value.trim()])),
      sku: this.sku.trim() || undefined, saleUnit: this.saleUnit,
      estimatedUnitWeightKg: this.weight ?? undefined, estimatedUnitVolumeM3: this.volume ?? undefined };
    await this.mutate((org, product, version) => this.api.updateProductVariant(org, product, id, version, variant));
  }
  async deactivate() {
    const id = this.retiring()?.id;
    if (id) await this.mutate((org, product, version) => this.api.deactivateProductVariant(org, product, id, version));
  }
  private async mutate(action: (org: string, product: string, version: number) => Promise<ProductView>) {
    const product = this.product();
    if (!product.id || product.version === undefined || this.busy()) return;
    const org = this.organizationId(), generation = this.auth.generation();
    this.busy.set(true); this.error.set('');
    try {
      const result = await action(org, product.id, product.version);
      if (org !== this.organizationId() || generation !== this.auth.generation()) return;
      this.editing.set(null); this.retiring.set(null); this.changed.emit(result);
    } catch (error) {
      if (org === this.organizationId() && generation === this.auth.generation()) this.error.set(apiMessage(error));
    } finally { this.busy.set(false); }
  }
  async refresh() {
    if (!this.product().id || this.busy()) return;
    const org = this.organizationId(), generation = this.auth.generation();
    this.busy.set(true);
    try {
      const product = await this.api.product(org, this.product().id!);
      if (org !== this.organizationId() || generation !== this.auth.generation()) return;
      this.editing.set(null); this.retiring.set(null); this.error.set(''); this.changed.emit(product);
    } catch (error) {
      if (generation === this.auth.generation()) this.error.set(apiMessage(error));
    } finally { this.busy.set(false); }
  }
}
