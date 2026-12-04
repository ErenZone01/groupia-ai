import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { SaspayIncidentConsoleApi, SaspayAccountingSnapshot } from '../payments/saspay-incidents.api';
import { Button } from '../../shared/ui/button';
@Component({
  selector:'g-platform-accounting-page',imports:[DatePipe,DecimalPipe,Button],styleUrl:'./platform.page.scss',
  template:`<header class="page-heading"><div><h1>Comptabilité</h1><p>Écritures du compte SasPay configuré.</p></div>
    <button gButton [disabled]="loading()" (click)="load()">{{ loading() ? 'Lecture en cours…' : 'Lire les écritures' }}</button></header>
    <p class="scope">L’autorisation financière SasPay est vérifiée séparément. Ces lectures ne modifient aucun solde.</p>
    @if(error()) { <p role="alert">{{ error() }}</p> }
    @if(data();as a) { <p class="scope">Lecture du {{ a.checkedAt | date:'dd/MM/yyyy HH:mm:ss':'+0000' }} · XOF</p>
      <section class="metrics"><article><span>Fonds marchands conservés</span><strong>{{ a.retainedMerchantPrincipal | number }}</strong></article>
        <article><span>Dont retraits réservés</span><strong>{{ a.reservedPayouts | number }}</strong></article>
        <article><span>Abonnements affectés à Groupia</span><strong>{{ a.subscriptionRevenue | number }}</strong></article>
        <article><span>Encaissements non affectés</span><strong>{{ a.unallocatedCollections | number }}</strong></article></section>
      <section class="panel"><h2>Positions par boutique</h2><p>Les déficits restent séparés : {{ a.merchantDeficits | number }} FCFA. {{ a.missingFeeProofs | number }} opérations sans preuve complète de frais.</p>
        <div class="table-scroll"><table><thead><tr><th>Boutique</th><th>Principal</th><th>Déjà reversé</th><th>Réservé</th><th>Abonnements</th><th>Non affecté</th></tr></thead><tbody>
          @for(row of a.organizations;track row.organizationId) { <tr><td>{{ row.organizationId }}</td><td>{{ row.merchantPrincipal | number }}</td><td>{{ row.paidPayouts | number }}</td><td>{{ row.reservedPayouts | number }}</td><td>{{ row.subscriptionRevenue | number }}</td><td>{{ row.unallocatedCollections | number }}</td></tr> }
          @empty { <tr><td colspan="6">Aucune écriture pour ce compte.</td></tr> }</tbody></table></div>
        <p>Ces positions ne certifient pas la solvabilité et ne donnent aucun droit de retrait. Les soldes initiaux et les opérations externes nécessitent les relevés fournisseur.</p>
      </section> }`,
})
export class PlatformAccountingPage {
  private readonly api=inject(SaspayIncidentConsoleApi);
  private readonly auth=inject(AuthService);
  readonly data=signal<SaspayAccountingSnapshot|null>(null);
  readonly loading=signal(false);readonly error=signal('');private revision=0;
  constructor() { effect(()=>{this.auth.generation();++this.revision;this.data.set(null);this.error.set('');this.loading.set(false);});
    inject(DestroyRef).onDestroy(()=>{++this.revision;}); }
  async load() { const revision=++this.revision,session=this.auth.generation();this.loading.set(true);this.data.set(null);this.error.set('');
    const current=()=>revision===this.revision && session===this.auth.generation();
    try { const data=await this.api.accounting();if(current())this.data.set(data); }
    catch(err){if(current())this.error.set(apiMessage(err));}finally{if(current())this.loading.set(false);}
  }
}
