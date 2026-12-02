import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/ui/icon';
import { Button } from '../../shared/ui/button';

@Component({
  selector: 'g-sales-page',
  imports: [RouterLink, Icon, Button],
  template: `
    <header class="page-heading"><div><h1>Mes ventes</h1>
      <p>Deux façons de vendre, un seul espace pour tout suivre.</p></div>
      <a gButton variant="secondary" routerLink="/app/products"><g-icon name="box" />Mon catalogue</a>
    </header>
    <div class="activities">
      <section><span class="activity-icon"><g-icon name="store" /></span>
        <h2>Vente directe</h2><p>Vendez vos produits disponibles et préparez les commandes de vos clients.</p>
        <a gButton routerLink="/app/vente-directe">Gérer mes offres<g-icon name="arrow" /></a>
        <a class="secondary-link" routerLink="/app/vente-directe/commandes">Voir les commandes directes</a>
      </section>
      <section><span class="activity-icon"><g-icon name="group" /></span>
        <h2>Groupages</h2><p>Regroupez les commandes et accompagnez vos clients jusqu’à la remise des produits.</p>
        <a gButton routerLink="/app/groupages">Gérer mes groupages<g-icon name="arrow" /></a>
        <a class="secondary-link" routerLink="/app/groupages/nouveau">Créer un groupage</a>
      </section>
    </div>`,
  styles: `
    .activities { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--s5); }
    section { display:flex; flex-direction:column; align-items:flex-start; gap:var(--s4);
      background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); padding:var(--s6); }
    .activity-icon { padding:var(--s3); display:flex; border-radius:var(--radius-md);
      background:var(--icon-background); color:var(--icon); }
    p { color:var(--muted); } section p { flex:1; max-width:45ch; }
    .secondary-link { min-height:44px; display:flex; align-items:center; }
    @media(max-width:600px) { .activities { grid-template-columns:1fr; } }
  `,
})
export class SalesPage {}
