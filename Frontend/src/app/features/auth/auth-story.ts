import { Component, input } from '@angular/core';
import { Brand } from '../../shared/ui/brand';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'g-auth-story',
  imports: [Brand, Icon],
  template: `<section class="story" aria-label="Découvrir les possibilités de Groupia">
    <g-brand />
    <div class="story-copy"><span>Votre espace commerçant</span>
      <h2>{{ registerMode() ? 'Votre commerce mérite son propre espace.' : 'Reprenez là où vous en étiez.' }}</h2>
      <p>Vente directe, groupages et paiements. Retrouvez toute votre activité au même endroit.</p>
    </div>
    <div class="preview" aria-label="Aperçu illustratif de l’espace commerçant">
      <div class="preview-head"><g-brand /><span>Votre boutique</span></div>
      <p>Votre activité commerciale</p>
      <div class="preview-metrics"><div><small>Ventes confirmées</small><strong>Vos ventes</strong></div><div><small>Commandes</small><strong>Votre suivi</strong></div></div>
      <div class="activities"><span><g-icon name="bag" /> Vente directe</span><span><g-icon name="group" /> Groupages</span></div>
      <div class="order"><g-icon name="orders" /><span>Du règlement à la remise<br /><small>Un suivi centralisé de vos commandes</small></span></div>
      <small class="illustration">Illustration des fonctionnalités</small>
    </div>
    <footer><span><g-icon name="check" /> Boutique à partager</span><span><g-icon name="check" /> Commande sans compte client</span></footer>
  </section>`,
  styles: `
    :host { display:block; height:100%; }
    .story { position:relative; isolation:isolate; overflow:hidden; height:100%; min-height:660px; display:flex; flex-direction:column; justify-content:space-between; gap:32px; padding:clamp(28px,4vw,56px); border-radius:24px; background:#272a2f; color:#fff; --text:#fff; --primary:#f3a58c; }
    .story:before { content:''; position:absolute; z-index:-1; width:330px; height:330px; border:44px solid #ffffff04; outline:44px solid #ffffff03; border-radius:50%; top:-180px; right:-150px; }
    .story>g-brand { font-size:25px; }
    .story-copy>span { font-size:11px; font-weight:650; text-transform:uppercase; letter-spacing:.12em; color:#f3a58c; }
    h2 { font-size:clamp(28px,3.4vw,46px); line-height:1.12; letter-spacing:-.04em; margin:16px 0; }
    .story-copy p { color:#d1d3d7; font-size:14px; line-height:1.7; }
    .preview { padding:20px; border-radius:18px; background:var(--surface); color:var(--text); --text:#272a2f; --surface:#f8f9fa; --primary:#aa452e; box-shadow:0 15px 40px #0003; transform:rotate(-1deg); }
    .preview-head { display:flex; justify-content:space-between; align-items:center; gap:12px; }
    .preview-head g-brand { font-size:21px; }
    .preview-head>span,.preview p,small { color:#5d6674; font-size:11px; }
    .preview-metrics,.activities { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .preview-metrics>div { padding:12px; background:#fff; border:1px solid #dfe1e5; border-radius:10px; }
    .preview-metrics strong { display:block; font-size:17px; margin-top:5px; }
    .activities { margin:12px 0; }
    .activities span { display:flex; align-items:center; gap:8px; background:#efe3dd; padding:12px; border-radius:10px; font-size:12px; font-weight:600; }
    .activities span+span { background:#e9ebee; }
    g-icon { width:18px; flex-shrink:0; }
    .order { display:flex; align-items:center; gap:12px; border-top:1px solid #dfe1e5; padding:14px 0 8px; font-size:12px; }
    .illustration { display:block; text-align:right; font-size:10px; }
    footer { display:flex; flex-wrap:wrap; gap:16px; color:#d1d3d7; font-size:11px; }
    footer span { display:flex; gap:6px; align-items:center; }
    footer g-icon { color:#f3a58c; }
  `,
})
export class AuthStory { readonly registerMode = input(false); }
