import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import { PlatformAdminControllerService } from '../../api/generated/services/platform-admin-controller.service';
import { PlatformOverview, PlatformOrganizationPage, PlatformOrganizationDetail, PlatformSubscriptionAnalytics } from '../../api/generated/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiMessage } from '../../core/http/api-error';
import { Button } from '../../shared/ui/button';
import { Badge } from '../../shared/ui/badge';
import { validatePlatformNumbers } from './platform-values';

@Component({
  selector:'g-platform-page', imports:[FormsModule,DatePipe,DecimalPipe,Button,Badge],
  templateUrl:'./platform.page.html', styleUrl:'./platform.page.scss',
})
export class PlatformPage {
  private readonly api = inject(PlatformAdminControllerService);
  private readonly auth = inject(AuthService);
  private readonly route = toSignal(inject(ActivatedRoute).data);
  readonly overview = signal<PlatformOverview|null>(null);
  readonly rows = signal<PlatformOrganizationPage|null>(null);
  readonly detail = signal<PlatformOrganizationDetail|null>(null);
  readonly analytics = signal<PlatformSubscriptionAnalytics|null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly detailError = signal('');
  readonly inspecting = signal(false);
  query=''; status=''; from=''; to=''; dueBefore='';
  private revision=0; private detailRevision=0;
  mode() { return this.route()?.['mode'] as string || 'overview'; }
  title() { return this.mode()==='overview' ? 'Vue d’ensemble' : this.mode()==='organizations' ? 'Boutiques' : 'Abonnements'; }
  label(value?:string) { return ({ACTIVE:'Actif',ARCHIVED:'Archivée',TRIALING:'Essai en cours',PAST_DUE:'Échu',SUSPENDED:'Suspendu',NOT_PROVISIONED:'Non provisionné'} as Record<string,string>)[value??''] ?? 'Indisponible'; }
  constructor() {
    effect(() => { this.route(); this.auth.generation(); untracked(() => { void this.load(); }); });
    inject(DestroyRef).onDestroy(() => { ++this.revision; ++this.detailRevision; });
  }
  async load(page=0) {
    const version=++this.revision, session=this.auth.generation();
    ++this.detailRevision; this.detail.set(null); this.detailError.set(''); this.inspecting.set(false);
    this.overview.set(null); this.rows.set(null); this.analytics.set(null); this.error.set(''); this.loading.set(true);
    const current=()=>version===this.revision && session===this.auth.generation();
    try {
      if (this.mode()==='overview') {
        const params={from:this.from||undefined,to:this.to||undefined};
        const [overview,analytics]=await Promise.all([
          firstValueFrom(this.api.platformOverview(params).pipe(timeout(15000))),
          firstValueFrom(this.api.platformSubscriptionAnalytics(params).pipe(timeout(15000))),
        ]);
        if(current()) { validatePlatformNumbers(overview); validatePlatformNumbers(analytics); this.overview.set(overview); this.analytics.set(analytics); }
      } else {
        const params={query:this.query.trim(),status:this.status||undefined,page,size:20};
        const result=await firstValueFrom((this.mode()==='organizations' ? this.api.platformOrganizations(params)
          : this.api.platformSubscriptions({...params,dueBefore:this.dueBefore||undefined})).pipe(timeout(15000)));
        if(current()) this.rows.set(validatePlatformNumbers(result));
      }
    } catch(err) { if(current()) this.error.set(err instanceof Error && err.message==='PLATFORM_NUMERIC_PRECISION'
      ? 'Ces montants dépassent la précision d’affichage garantie. Aucun chiffre arrondi ne sera présenté.' : apiMessage(err)); }
    finally { if(current()) this.loading.set(false); }
  }
  async inspect(id?:string) {
    if(!id) return;
    const revision=++this.detailRevision,session=this.auth.generation();
    this.detail.set(null);this.detailError.set('');this.inspecting.set(true);
    const current=()=>revision===this.detailRevision && session===this.auth.generation();
    try { const result=await firstValueFrom(this.api.platformOrganizationDetail({id}).pipe(timeout(15000)));
      if(current()) this.detail.set(validatePlatformNumbers(result));
    } catch(err) { if(current()) this.detailError.set(apiMessage(err)); }
    finally { if(current()) this.inspecting.set(false); }
  }
}
