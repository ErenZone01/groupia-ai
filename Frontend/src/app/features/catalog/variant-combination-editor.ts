import { Component, computed, effect, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '../../shared/ui/button';
import { Input } from '../../shared/forms/input';
import { Select } from '../../shared/forms/select';
import { VariantDraft } from './variant-editor';
import { generateCombinations, normalizeOption, OptionDimension } from './variant-combinations';

@Component({
  selector: 'g-variant-combination-editor',
  imports: [FormsModule, Button, Input, Select],
  template: `
    @if (!dimensions().length) { <p>Produit simple, sans option.</p> }
    @for (dimension of dimensions(); track $index; let index = $index) {
      <fieldset class="dimension">
        <legend>Option {{ index + 1 }}</legend>
        <div class="dimension-heading">
          <label>Type d’option {{ index + 1 }}
            <select gSelect [ngModelOptions]="{ standalone: true }" [ngModel]="dimension.key"
              (ngModelChange)="patch(index, { key: $event })">
              @for (type of types; track type.key) {
                <option [value]="type.key" [disabled]="used(type.key, index)">{{ type.label }}</option>
              }
            </select>
          </label>
          <button gButton variant="ghost" type="button" [attr.aria-label]="'Retirer l’option ' + (index + 1)"
            (click)="remove(index)">Retirer</button>
        </div>
        <ul class="chips" [attr.aria-label]="'Valeurs de l’option ' + (index + 1)">
          @for (value of dimension.values; track value) {
            <li><span>{{ value }}</span><button type="button" [attr.aria-label]="'Retirer ' + value"
              (click)="removeValue(index, value)">×</button></li>
          }
        </ul>
        <div class="value-entry">
          <label class="sr-only" [for]="'option-value-' + index">Valeur de l’option {{ index + 1 }}</label>
          <input gInput [id]="'option-value-' + index" maxlength="120" placeholder="Ex. Noir, M…"
            [ngModelOptions]="{ standalone: true }" [ngModel]="dimension.draft"
            (ngModelChange)="patch(index, { draft: $event })"
            (keydown.enter)="$event.preventDefault(); addValue(index)" />
          <button gButton variant="secondary" type="button" [disabled]="!dimension.draft.trim()"
            [attr.aria-label]="'Ajouter la valeur à l’option ' + (index + 1)" (click)="addValue(index)">Ajouter</button>
        </div>
      </fieldset>
    }
    <button gButton variant="secondary" type="button" [disabled]="dimensions().length >= types.length"
      (click)="addDimension()">Ajouter une option</button>
    @if (inputError()) { <p role="alert" class="form-error">{{ inputError() }}</p> }
    @if (dimensions().length) {
      @if (combinations().error) { <p role="status" class="muted">{{ combinations().error }}</p> }
      @else {
        <section class="combinations" aria-label="Combinaisons de variantes">
          <h3>{{ selected().length }} combinaison(s) retenue(s)</h3>
          <p class="muted">Décochez celles que vous ne vendez pas.</p>
          @for (item of combinations().items; track item.key) {
            <label class="combination"><input type="checkbox" [checked]="!excluded().has(item.key)"
              (change)="toggle(item.key)" /> <span>{{ item.label }}</span></label>
          }
          @if (!selected().length) { <p role="alert" class="form-error">Sélectionnez au moins une combinaison.</p> }
        </section>
        <details class="advanced">
          <summary>Informations avancées (facultatif)</summary>
          @for (item of selected(); track item.key) {
            <fieldset class="dimension"><legend>{{ item.label }}</legend>
              <label>SKU (facultatif)<input gInput maxlength="64" [ngModelOptions]="{ standalone: true }"
                [ngModel]="details()[item.key]?.sku ?? ''" (ngModelChange)="detail(item.key, { sku: $event })" /></label>
              <label>Unité de vente<select gSelect [ngModelOptions]="{ standalone: true }"
                [ngModel]="details()[item.key]?.saleUnit ?? 'UNIT'" (ngModelChange)="detail(item.key, { saleUnit: $event })">
                <option value="UNIT">Unité</option><option value="PAIR">Paire</option>
                <option value="SET">Ensemble</option><option value="PACK">Lot</option>
              </select></label>
              <div class="field-grid">
                <label>Poids estimé par unité (kg)<input gInput type="number" min="0.000001" step="any"
                  [ngModelOptions]="{ standalone: true }" [ngModel]="details()[item.key]?.weight ?? null"
                  (ngModelChange)="detail(item.key, { weight: $event })" /></label>
                <label>Volume estimé par unité (m³)<input gInput type="number" min="0.000001" step="any"
                  [ngModelOptions]="{ standalone: true }" [ngModel]="details()[item.key]?.volume ?? null"
                  (ngModelChange)="detail(item.key, { volume: $event })" /></label>
              </div>
            </fieldset>
          }
        </details>
      }
    }
  `,
  styles: `
    :host { display:block; min-width:0; }
    .dimension { min-width:0; border:1px solid var(--border); border-radius:var(--radius-md); padding:var(--s3); margin:0 0 var(--s3); }
    .dimension-heading,.value-entry { display:flex; gap:var(--s2); align-items:end; }
    .dimension-heading label,.value-entry input { flex:1; min-width:0; }
    label { display:grid; gap:var(--s2); }
    .chips { display:flex; flex-wrap:wrap; gap:var(--s2); list-style:none; padding:0; margin:var(--s3) 0; }
    .chips li { display:flex; align-items:center; border:1px solid var(--border); border-radius:var(--radius-sm); padding-left:var(--s2); max-width:100%; }
    .chips span { overflow-wrap:anywhere; min-width:0; }
    .chips button { min-width:44px; min-height:44px; border:0; background:transparent; color:var(--muted); }
    .combinations { margin-top:var(--s4); padding-top:var(--s3); border-top:1px solid var(--border); }
    h3 { font-size:var(--text-sm); }
    .combination { display:flex; align-items:center; min-height:44px; border-bottom:1px solid var(--border); padding:var(--s2); overflow-wrap:anywhere; }
    .combination input { width:18px; height:18px; accent-color:var(--primary); flex-shrink:0; }
    .advanced { margin-top:var(--s3); }
    summary { min-height:44px; cursor:pointer; padding:var(--s2) 0; }
    .field-grid { margin-top:var(--s3); }
  `,
})
export class VariantCombinationEditor {
  readonly changed = output<{ variants: VariantDraft[]; valid: boolean }>();
  readonly dimensions = signal<OptionDimension[]>([]);
  readonly excluded = signal<ReadonlySet<string>>(new Set());
  readonly details = signal<Record<string, Omit<VariantDraft, 'options'>>>({});
  readonly inputError = signal('');
  readonly types = [
    { key: 'color', label: 'Couleur' }, { key: 'size', label: 'Taille' },
    { key: 'shoeSize', label: 'Pointure' }, { key: 'capacity', label: 'Capacité' },
    { key: 'material', label: 'Matière' },
  ];
  readonly combinations = computed(() => generateCombinations(this.dimensions()));
  readonly selected = computed(() => this.combinations().items.filter(item => !this.excluded().has(item.key)));
  constructor() {
    effect(() => this.changed.emit({
      valid: !this.combinations().error && (!this.dimensions().length || !!this.selected().length),
      variants: this.selected().map(item => ({ options: item.options,
        ...(this.details()[item.key] ?? { sku: '', weight: null, volume: null }) })),
    }));
  }
  used(key: string, index: number) { return this.dimensions().some((d, i) => i !== index && d.key === key); }
  patch(index: number, patch: Partial<OptionDimension>) {
    this.inputError.set('');
    this.dimensions.update(items => items.map((d, i) => i === index ? { ...d, ...patch } : d));
  }
  addDimension() {
    const type = this.types.find(t => !this.used(t.key, -1));
    if (type) this.dimensions.update(items => [...items, { key: type.key, values: [], draft: '' }]);
  }
  remove(index: number) { this.dimensions.update(items => items.filter((_, i) => i !== index)); }
  addValue(index: number) {
    const dimension = this.dimensions()[index];
    const value = dimension.draft.normalize('NFKC').replace(/\s+/gu, ' ').trim();
    if (!value || value.length > 120) return;
    if (dimension.values.some(v => normalizeOption(v) === normalizeOption(value))) {
      this.inputError.set('Cette valeur est déjà présente.');
      return;
    }
    this.patch(index, { values: [...dimension.values, value], draft: '' });
  }
  removeValue(index: number, value: string) {
    this.patch(index, { values: this.dimensions()[index].values.filter(v => v !== value) });
  }
  toggle(key: string) {
    this.excluded.update(items => { const next = new Set(items); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  }
  detail(key: string, patch: Partial<Omit<VariantDraft, 'options'>>) {
    this.details.update(items => ({ ...items, [key]: { ...(items[key] ?? { sku: '', weight: null, volume: null }), ...patch } }));
  }
}
