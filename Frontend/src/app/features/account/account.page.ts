import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { AuthControllerService } from '../../api/generated/services/auth-controller.service';
import { MeProfile } from '../../api/generated/models';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService, ThemePreference } from '../../core/theme/theme.service';
import { supportContact } from '../../core/config/support';
import { Button } from '../../shared/ui/button';
import { Icon } from '../../shared/ui/icon';
import { Select } from '../../shared/forms/select';

@Component({
  selector: 'g-account-page',
  imports: [RouterLink, Button, Icon, Select],
  templateUrl: './account.page.html',
  styleUrl: './account.page.scss',
})
export class AccountPage {
  readonly mode = inject(ActivatedRoute).snapshot.data['mode'] as 'settings' | 'profile' | 'help';
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly api = inject(AuthControllerService);
  readonly contact = supportContact;
  private readonly revision = signal(0);
  private readonly result = signal<{ generation: number; value: MeProfile | null; failed: boolean } | null>(null);
  readonly profile = computed(() => this.result()?.generation === this.auth.generation() ? this.result()?.value : null);
  readonly failed = computed(() => this.result()?.generation === this.auth.generation() && this.result()?.failed);
  readonly loading = computed(() => this.mode === 'profile' && !this.profile() && !this.failed());
  readonly title = this.mode === 'profile' ? 'Mon profil' : this.mode === 'help' ? 'Aide et assistance' : 'Paramètres';
  readonly questions = [
    { title: 'Comment commencer à vendre ?', text: 'Ajoutez un produit au catalogue, puis publiez une offre directe ou ouvrez un groupage. Partagez le lien public avec vos clientes : elles peuvent commander sans compte marchand.', path: '/app/products', action: 'Ouvrir le catalogue' },
    { title: 'Un paiement reste à vérifier', text: 'Consultez son état dans Encaissements. Une redirection ou un message du fournisseur ne confirme pas le règlement. Ne demandez pas un deuxième paiement tant que le premier reste à vérifier.', path: '/app/paiements', action: 'Consulter les encaissements' },
    { title: 'Quand puis-je retirer mes fonds ?', text: 'Le montant disponible dépend des règlements vérifiés, des réserves et de la clôture des ventes. Une demande en cours ou incertaine garde ses fonds réservés. Les frais et le montant net sont présentés avant confirmation.', path: '/app/versements', action: 'Consulter mes finances' },
    { title: 'Mon abonnement a expiré', text: 'Le renouvellement permet de lancer de nouvelles activités. Vos commandes et obligations existantes restent accessibles selon vos permissions. Vérifiez toute tentative en cours avant de recommencer un paiement.', path: '/app/abonnement', action: 'Voir mon abonnement' },
    { title: 'Comment régler les frais de livraison ?', text: 'Choisissez vos régions de livraison et leurs tarifs. Un tarif vide reste à confirmer ; il ne signifie pas une livraison gratuite. Le client accepte le total vérifié avant de créer sa commande directe.', path: '/app/boutique/livraison', action: 'Configurer la livraison' },
    { title: 'Les tâches à traiter sont-elles des messages envoyés ?', text: 'Les priorités de votre espace viennent des commandes et groupages. Elles ne prouvent pas qu’un SMS, un e-mail ou un message WhatsApp a été envoyé. Consultez le dossier concerné pour son état actuel.', path: '/app/accueil', action: 'Voir mes priorités' },
  ];
  constructor() {
    effect((cleanup) => {
      const generation = this.auth.generation();
      this.revision();
      if (this.mode !== 'profile' || !this.auth.signedIn()) return;
      this.result.set(null);
      const subscription = untracked(() => this.api.me().pipe(timeout(15000)).subscribe({
        next: value => { if (generation === this.auth.generation()) this.result.set({ generation, value, failed: false }); },
        error: () => { if (generation === this.auth.generation()) this.result.set({ generation, value: null, failed: true }); },
      }));
      cleanup(() => subscription.unsubscribe());
    });
  }
  retry() { this.revision.update(value => value + 1); }
  setTheme(value: ThemePreference) { this.theme.setPreference(value); }
}
