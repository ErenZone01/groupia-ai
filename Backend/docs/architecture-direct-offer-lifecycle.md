# Cycle des offres directes et création par lot

## Contrat

La migration additive 068 conserve les offres historiques. `publicationStatus` distingue `DRAFT`, `PUBLISHED`, `HIDDEN`, `ARCHIVED` et `UNPUBLISHED` (ancienne offre non publiée dont l’historique est inconnu). L’épuisement reste une propriété distincte : `stockAvailable = 0`. Une variante inutilisable dans le catalogue n’est jamais présentée comme archivée sans preuve.

Les opérations privées exigent un utilisateur actif et la permission `MANAGE_CATALOG` de la boutique cible. La lecture exige `VIEW_CATALOG`. Les endpoints sont sous `/api/organizations/{organizationId}/direct-store/offers` :

- `POST /{offerId}/archive`, corps `{version}` : masque et archive l’offre, incrémente sa version commerciale.
- `POST /{offerId}/restore`, corps `{version}` : restaure sans republier, incrémente sa version commerciale.
- `POST /batch`, en-tête UUID `Idempotency-Key`, corps `{published, offers:[{variantId,priceXof,stockMode,available}]}` : crée atomiquement 1 à 100 offres, publiées ou en brouillon. `LIMITED` exige une quantité entière de 0 à 1 000 000 000 ; `UNLIMITED` exige `available:null`. Le prix XOF reste entier entre 1 et 999 999 999 999.

La limite existante de 100 offres par boutique inclut les archives. La variante doit être active et appartenir à la boutique. Une variante déjà proposée, même archivée, doit être restaurée plutôt que recréée. La publication vérifie l’éligibilité à une nouvelle activité. Les médias exposés sont uniquement les images publiques prêtes du module media.

## Atomicité et reprise

Le verrou de la vitrine, également utilisé par les opérations de stock, sérialise création et archivage. Toutes les validations précèdent l’insertion du lot ; une erreur annule la transaction entière. Les lignes créées conservent un reçu immuable : clé de demande et SHA-256 du contenu normalisé (ordre des variantes indifférent).

Une reprise avec la même clé et le même contenu restitue l’état actuel des offres. Elle ne réapplique ni prix, ni stock, ni publication après une modification ultérieure. La même clé avec un contenu différent produit `409 DIRECT_BATCH_KEY_REUSED`. Les permissions sont revérifiées avant toute reprise. La clé est isolée par organisation et n’accorde aucun accès.

Angular conserve la clé et la commande dans sessionStorage, isolées par session authentifiée et boutique, avant le premier POST. Après une réponse absente ou une erreur serveur, le formulaire propose uniquement la reprise de cette commande. Un rejet explicite permet de corriger le lot. Le récapitulatif précède tout envoi. Le changement de contexte invalide les réponses tardives ; il n’annule pas une transaction déjà reçue par le serveur.

## Stocks et finances

L’archivage ne change ni `stock_committed` ni `stock_version`, ne libère aucune réservation et ne modifie aucune commande, obligation ou tentative de paiement. Les versions commerciale et de stock restent indépendantes. Les règles existantes d’annulation, remboursement vérifié, réservation et remise restent applicables. La restauration n’ouvre jamais automatiquement la vente.

La création du lot n’appelle aucun prestataire financier et ne crée aucune commande. Les capacités LIVE et l’éligibilité des paiements demeurent inchangées.
