# Politique de retrait exposée à l’interface

`GET /api/organizations/{organizationId}/merchant-balance` et la lecture des fonds d’un groupage conservent leurs permissions `VIEW_PAYMENTS`, leur isolation `REPEATABLE_READ` et `Cache-Control: no-store`. Le champ additif `payoutPolicy` décrit les limites **informatives** applicables au moment `asOf`, en XOF.

- `mode`: `DISABLED`, `EXTERNAL` (prestataire historique), `PILOT` ou `GENERAL`.
- `maximumPerRequest`: zéro si fermé, plafond configuré pour SasPay, absent pour le paiement historique du solde admissible.
- `remainingDailyAllowance`: budget journalier restant en mode général, après toutes les intentions SasPay du jour UTC, même ultérieurement clôturées. UTC et Africa/Dakar ont la même frontière quotidienne.
- `directPayoutsEnabled`: disponibilité du chemin direct, sans certifier l’admissibilité d’une commande.
- `verificationAvailable`: une intention existante peut encore être vérifiée lorsque l’envoi est fermé.
- `methods`: moyens de retrait supportés ; pour SasPay seuls les réseaux de payout configurés sont publiés, avec Wave uniquement dans le pilote LIVE restreint. Ce ne sont pas les moyens d’encaissement.

La lecture ne contacte pas le fournisseur, ne crée pas de devis et ne réserve aucun fonds. Elle réutilise les mêmes limites et le même décompte journalier que les transactions. Aucun flag, plafond, bénéficiaire ou compte n’est activé ou augmenté par cette évolution. Une configuration générale invalide ne retombe pas sur le pilote.

Le devis et la réservation restent les seules autorités : contrôle du rôle actif, de la source, du solde, des réserves/incidents, des limites, de la destination, des frais et de l’expiration. Les restrictions du pilote sur la commande, le réseau, la boutique et les autorisations indépendantes restent appliquées par ces contrôles. La politique informative ne constitue pas une autorisation de transfert.

Aucune migration de données. Déploiement backend avant frontend ; un ancien client ignore le nouveau champ. Le frontend doit bloquer une nouvelle demande SasPay s’il ne peut pas lire les limites, tout en laissant l’historique consultable. Un retour arrière de cette projection n’affecte ni le registre, ni les devis existants, ni les réserves.
