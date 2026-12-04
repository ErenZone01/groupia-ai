# Compte, boutique et assistance V4.6

- `/app/parametres` : accès profil, boutique, livraison, abonnement, thèmes et aide.
- `/app/profil` : lecture de `GET /api/auth/me`, prénom/nom seulement. Aucun endpoint de mutation d’identité ni de mot de passe ajouté. Déconnexion via le mécanisme de révocation existant.
- `/app/aide` : FAQ des parcours existants. Les tâches de l’accueil ne sont pas présentées comme des messages effectivement envoyés.
- `/app/boutique` : informations de l’organisation sélectionnée, changement de boutique et véritable vitrine directe. Une vitrine sans offre publiée n’est pas présentée comme ouverte.
- `/app/boutique/livraison` : même composant `DeliverySettings` que Vente directe ; GET/PUT `direct-store/delivery-policy` et `direct-store/shipping-fees`, versions serveur conservées. Un conflit propose de recharger ; les données d’une ancienne boutique/session ne remplacent pas celles du contexte actuel. Un tarif vide reste distinct de zéro. Les groupages gardent leurs propres conditions.

## Contact authentique à renseigner avant lancement

Les champs publics `supportEmail` et `supportUrl` se trouvent dans les configurations Angular `Frontend/src/app/core/config/environment.ts` et `environment.development.ts`. Ils sont volontairement vides. Renseigner uniquement les coordonnées contrôlées et approuvées par le propriétaire de Groupia, puis reconstruire l’application.

L’e-mail est validé avant de produire un lien `mailto:`. L’URL doit être HTTPS, sans identifiant ni mot de passe. Une configuration absente ou invalide ne génère aucun faux lien d’assistance : la page l’indique explicitement. Aucun service tiers ni envoi de message n’est activé. Ces champs sont publics dans le bundle et ne doivent jamais contenir un secret.

Le profil masque volontairement les coordonnées que l’API n’expose pas. La refonte ne crée aucun parcours fictif de changement de téléphone, mot de passe ou nom légal de boutique. Le nom public de vitrine reste géré par l’API existante de Vente directe.
