# Récapitulatif public de groupage V4.6

`POST /api/public/groupings/{publicIdentifier}/checkout-preview` reçoit le même contact et les mêmes lignes versionnées que le checkout. Le serveur résout la boutique à partir de l’identifiant public et applique l’admission du groupage, la validité des offres, leurs révisions et les règles de transport existantes.

La transaction courte conserve le verrou de campagne requis par `CheckoutAdmission`. Elle ne crée aucun client, aucune commande, aucune obligation ni tentative de paiement, et ne consomme aucun numéro de commande. La réponse `no-store` ne contient que devise, articles, frais de service, transport estimé, transport payable maintenant, total initial, indicateur de transport ultérieur et instant serveur. Aucun contact, identifiant de boutique privé ou jeton n’est renvoyé.

`CheckoutAmounts` partage le calcul BigDecimal et ses limites avec les snapshots de `Order.place`. Le récapitulatif est indicatif : la création idempotente de commande revalide les lignes et les prix. Le parcours Angular vérifie aussi le total du suivi privé contre le montant accepté avant toute initiation hébergée. Un changement de montant ou une commande expirée interrompt le paiement et renvoie au suivi pour une nouvelle décision explicite.

La capacité publique `GET /api/public/checkout/payment-policy?type=ORDER|DIRECT_ORDER` est une information d’interface. Elle ne remplace aucune autorisation de paiement et ne promet pas l’éligibilité d’une commande particulière. Elle publie seulement `provider`, `available` et `customerEmailRequired`. Le secours e-mail ne peut activer ni le prestataire ni les gates de vente directe. Les abonnements sont refusés sur ce contrat.

Validation : `OrderingIntegrationTests` vérifie les montants avant/après création pour les deux modes de collecte, l’absence de mutations lors de l’aperçu, le rejet des prix périmés et des offres étrangères. Les tests de paiement hébergé vérifient le montant, le jeton privé, la reprise idempotente et l’absence de redirection pendant une réconciliation. Les scénarios navigateur bloquent tout trafic réel vers les prestataires.
