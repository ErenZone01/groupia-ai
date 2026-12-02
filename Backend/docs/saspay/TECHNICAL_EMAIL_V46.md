# Préparation de l’adresse technique SasPay

Le secours est désactivé par défaut. Aucune adresse réelle, aucun accord fournisseur et aucune activation ne sont inclus dans le dépôt.

Configuration serveur uniquement : `SASPAY_TECHNICAL_EMAIL_ENABLED=false`, `SASPAY_TECHNICAL_EMAIL_ADDRESS` vide, `SASPAY_TECHNICAL_EMAIL_PROVIDER_APPROVAL_REFERENCE` vide. L’activation sans adresse valide et référence d’accord échoue au démarrage. Les domaines réservés de démonstration sont refusés. Cette validation syntaxique ne prouve ni la délivrabilité ni la propriété de la boîte.

Avant toute activation, le propriétaire doit fournir une boîte réelle sous son contrôle et conserver l’accord écrit SasPay autorisant son usage pour plusieurs payeurs. L’accord doit couvrir les reçus, les données personnelles reçues, la confidentialité, les accès à la boîte, la rétention et l’assistance. La référence de cet accord est configurée côté serveur ; aucune valeur dans le code ne constitue un accord.

La politique n’autorise que les cibles ORDER et DIRECT_ORDER. Les abonnements exigent toujours leurs coordonnées de facturation propres. Une adresse client fournie est prioritaire ; une adresse invalide n’est jamais silencieusement remplacée. L’adresse technique est injectée uniquement dans `customer_email` du payload hébergé sortant. Elle n’est jamais écrite dans le client, la commande, le contexte de paiement persisté ou une réponse publique, ni journalisée.

Les validations commerciales, jetons privés, montants et idempotence sont inchangés. Les tests utilisent exclusivement un serveur HTTP synthétique local.

État V4.6 : préparation backend réalisée ; intégration d’une capacité publique ne révélant que la nécessité d’une adresse et adaptation des formulaires avant le récapitulatif encore à terminer. Ne pas masquer les champs du frontend tant que ce contrat n’est pas branché. Tant que le secours est désactivé, l’e-mail nécessaire doit être demandé avant la confirmation de commande, jamais après par surprise.
