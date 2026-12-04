import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeliverySettings } from '../direct-sales/delivery-settings';
import { Button } from '../../shared/ui/button';

@Component({
  selector: 'g-delivery-page', imports: [RouterLink, Button, DeliverySettings],
  template: `<div class="page-heading"><div><p class="eyebrow">Ma boutique</p><h1>Livraison et tarifs</h1></div><a gButton variant="secondary" routerLink="/app/boutique">Ma boutique</a></div>
    <p class="muted introduction">Ces paramètres concernent votre vente directe. Chaque groupage conserve ses propres conditions de transport.</p>
    <section class="delivery-card"><g-delivery-settings /></section>`,
  styles: `:host { display:block; max-width:960px; margin:auto; } .introduction { margin-bottom:20px; }
    .delivery-card { padding:24px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); }
    @media(max-width:600px) { .delivery-card { padding:16px; } }`,
})
export class DeliveryPage {}
