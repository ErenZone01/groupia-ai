import { Component, DestroyRef, effect, inject, LOCALE_ID, signal, untracked } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { PlatformAccess } from '../../core/auth/platform-access';
import { ThemeService } from '../../core/theme/theme.service';
import { Brand } from '../../shared/ui/brand';
import { Icon } from '../../shared/ui/icon';
import { Button } from '../../shared/ui/button';

registerLocaleData(localeFr);

@Component({
  selector: 'g-platform-layout',
  providers: [{ provide: LOCALE_ID, useValue: 'fr-FR' }],
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Brand, Icon, Button],
  template: `
    <a class="skip" href="#platform-content">Aller au contenu</a>
    <aside><a routerLink="/administration" class="brand"><g-brand /></a><p class="eyebrow">Administration</p>
      @if (access.allowed()) { <nav aria-label="Administration Groupia">
        @for (item of links; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}"
            ariaCurrentWhenActive="page"><g-icon [name]="item.icon" />{{ item.label }}</a>
        }
      </nav> }
      <a class="return" routerLink="/app/accueil"><g-icon name="store" />Retour à ma boutique</a>
    </aside>
    <div class="workspace"><header><span>Groupia · Supervision globale</span>
      <label><span class="sr-only">Thème</span><select aria-label="Thème" [value]="theme.preference()"
        (change)="setTheme($any($event.target).value)"><option value="system">Système</option>
        <option value="light">Clair</option><option value="dark">Sombre</option></select></label>
    </header><main id="platform-content" tabindex="-1">
      @if (loading()) { <p role="status">Vérification de l’accès…</p> }
      @else if (access.allowed()) { <router-outlet /> }
      @else { <section class="denied"><g-icon name="shield" /><h1>Accès réservé</h1>
        <p>Votre session ne dispose pas de l’autorisation plateforme requise. En production, une vérification multifacteur récente est également nécessaire.</p>
        <button gButton (click)="check()">Vérifier à nouveau</button><a routerLink="/app/accueil">Retour à ma boutique</a></section> }
    </main></div>`,
  styleUrl: './platform-layout.scss',
})
export class PlatformLayout {
  readonly access = inject(PlatformAccess);
  readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  readonly loading = signal(true);
  private revision = 0;
  readonly links = [
    {path:'/administration',label:'Vue d’ensemble',icon:'home'},
    {path:'/administration/boutiques',label:'Boutiques',icon:'store'},
    {path:'/administration/abonnements',label:'Abonnements',icon:'calendar'},
    {path:'/administration/incidents',label:'Incidents',icon:'shield'},
    {path:'/administration/comptabilite',label:'Comptabilité',icon:'card'},
  ];
  constructor() {
    effect(() => { this.auth.generation(); untracked(() => { void this.check(); }); });
    inject(DestroyRef).onDestroy(() => { ++this.revision; });
  }
  async check() {
    const revision = ++this.revision;
    this.loading.set(true);
    await this.access.refresh();
    if (revision === this.revision) this.loading.set(false);
  }
  setTheme(value:string) {
    if (value === 'light' || value === 'dark' || value === 'system') this.theme.setPreference(value);
  }
}
