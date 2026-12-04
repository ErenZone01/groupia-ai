# Reprise d’une création de groupage — V4.6

`POST /api/organizations/{organizationId}/grouping-campaigns` accepte désormais un en-tête facultatif `Idempotency-Key` au format UUID. Les clients historiques restent compatibles sans en-tête. Le wizard Angular en fournit toujours un.

Une même clé et un même corps renvoient le **groupage actuel**, avec ses offres et son statut actuels, sans réappliquer le titre, les conditions, les offres ou une publication antérieurs. Une autre commande utilisant cette clé reçoit `409 GROUPING_CREATION_KEY_REUSED`. La réponse reste `201` avec le même `Location` pour préserver le contrat historique ; elle ne signifie pas que le replay a créé une nouvelle ligne.

## Atomicité et droits

`GroupingCreationService` vérifie `MANAGE_GROUPINGS` avant de consulter le reçu. Le chemin de reprise relit le dossier via les contrôles de lecture existants. Une adhésion révoquée, un lecteur ou un utilisateur extérieur ne peut donc pas utiliser une clé connue pour obtenir le groupage. La clé est scoped à l’organisation, pas un jeton d’accès.

Un verrou transactionnel PostgreSQL, calculé à partir de l’organisation et de la clé, sérialise les premières requêtes concurrentes. La création et son reçu sont validés dans la même transaction. Le journal conserve uniquement l’empreinte SHA-256 du corps, l’identifiant du groupage et la date ; pas de corps, secret ou coordonnées client. Une collision de hachage de verrou retarde seulement une commande distincte ; la clé primaire exacte reste `(organization_id, request_id)`.

Le contrôle d’abonnement est maintenu pour toute création nouvelle. Après expiration, un replay peut retrouver une activité déjà créée ; l’ajout d’offres et la publication continuent d’utiliser leurs contrôles métier habituels.

## Navigateur

Avant le premier POST, le wizard écrit la clé et la commande commerciale figée dans `sessionStorage`, sous `groupia.groupage-create:{sessionId}:{organizationId}`. Aucun mot de passe, jeton d’accès ou renseignement client n’est stocké. Si cette écriture échoue, aucun POST n’est envoyé. Une reprise corrompue bloque une nouvelle création et oriente vers les groupages existants.

Le rechargement affiche une action explicite de reprise, sans écriture automatique. Celle-ci rejoue la création avec la même clé et le même corps, ajoute seulement les offres encore absentes d’un brouillon, puis publie seulement si les variantes et prix correspondent à la commande confirmée. Un groupage déjà ouvert ou terminé est retrouvé sans nouvelle transition. Un changement de boutique/session ou la destruction de la page invalide les réponses tardives.

Limite : `sessionStorage` permet la reprise dans l’onglet courant, pas la récupération après suppression de ce stockage ou depuis un autre appareil. Le dossier serveur reste accessible dans la liste des groupages. La clé n’est pas un mécanisme de sauvegarde universel.

## Migration et retour arrière

`069-grouping-creation-receipts.sql` ajoute une table, ses contraintes et sa clé étrangère composite vers le groupage de la même organisation. Aucun historique commercial existant n’est modifié. Pour revenir au code précédent, conserver la table et les reçus ; ne pas supprimer les données et ne pas modifier les migrations déjà appliquées. Un ancien client sans clé ne bénéficie pas de cette protection.

## Vérifications

`GroupingIntegrationTests` couvre les appels concurrents, le replay après publication et expiration d’essai, les corps différents, l’isolation organisationnelle, les permissions, la révocation et les commandes rejetées. `OpenApiIntegrationTests` vérifie l’en-tête facultatif UUID. `e2e/groupage-recovery-v46.spec.ts` couvre les pertes de réponse de création et de publication, le rechargement, l’absence de POST automatique et le refus de stockage.
