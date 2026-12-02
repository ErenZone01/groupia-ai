# Groupia V4.6 — implémentation et reprise

## État de la mission

Mission en cours, PR à conserver en brouillon tant que toutes les lignes obligatoires ne sont pas validées. Base : `5d74f7a6f3ddeb2059371c34900484fb9ad9ca9b` ; branche : `codex/groupia-v46-full-refactor`. Références V4.6 lues intégralement. Les documents et captures apportés par le propriétaire sont conservés sans modification.

## Matrice de couverture

| Lot / routes | Actions et permissions à préserver | API / validation | Statut |
| --- | --- | --- | --- |
| Socle / toutes | thèmes persistants, clavier, responsive, navigation à cinq destinations | composants partagés ; tests navigation et visuels | En cours |
| Accueil / statistiques | boutique courante, périodes, données commerciales hors frais | analytics/business ; états chargement/vide/erreur | À vérifier |
| Catalogue / products | options, combinaisons, photos, versions, archivage/restauration | catalogue ; recherche/tri/pagination serveur | À réaliser |
| Vente directe | offres distinctes, publication par lot, stock et prix versionnés | direct-sales ; réservation et annulation sûres | À réaliser |
| Groupages / nouveau / :id | quatre étapes, Suivi/Dossier, toutes transitions et diagnostics | campagnes, fournisseur, transport, distribution, clôture | À réaliser |
| Commandes / orders / vente-directe/commandes | recherche globale, identité type+ID, détails, filtres, confirmations | projection paginée ; permissions par type | À réaliser |
| Finances / paiements / versements | preuves, frais/devis, réserves, états incertains, remboursements | contrats existants ; pas de changement des gates LIVE | À réaliser |
| Public / v / g / public/groupages | variantes stables, panier isolé, livraison/GPS, récapitulatif | contrats publics ; checkout idempotent SasPay hébergé | À réaliser |
| Retour paiement / suivi / récupération | statut serveur, token privé, OTP, reprise sans doublon | API de suivi et réconciliation | À vérifier |
| Auth / boutique / menu / paramètres / aide | validations réelles, logout, profil lecture seule, support configuré | identity, organization, livraison | À réaliser |
| Abonnement | prix/essai serveur, J−7, factures, période future, obligations existantes | subscription ; preuve vérifiée | À réaliser |
| Administration globale | accès spécifique, lecture seule boutiques/abonnements, statistiques SaaS | nouveaux endpoints platform/admin, tests PostgreSQL et HTTP | En cours |
| Incidents / comptabilité | accès opérateur existant, journal append-only, compteurs attendus | endpoints SasPay existants ; aucune mutation financière ajoutée | À intégrer au shell admin |
| E-mail technique SasPay | opt-in, accord fournisseur, jamais contact client ni abonnement | configuration backend et tests | À réaliser |

## Vérifications exécutées

- `git fetch origin main` : base locale à jour ; PR #83 concurrente en brouillon, non modifiée. Tickets #96, #84 et #98 consultés.
- `npm test` dans Frontend, baseline : **54 fichiers / 559 tests réussis**. Première tentative sandbox refusée par l'accès aux dépendances ; relance locale autorisée réussie.
- `mvnw.cmd --batch-mode --no-transfer-progress verify` initial : 1604 tests, 1602 réussis, 2 échecs de migrations. La migration 066 a été ajoutée pendant cette longue exécution : les tests lisaient le nouveau master source mais le master compilé antérieur. Les deux tests concernés (`SubscriptionBillingMigrationTests`, `SubscriptionMigrationTests`) ont ensuite réussi après recompilation. Ne pas présenter ce lancement initial comme un baseline entièrement vert.
- Vérification ciblée `PlatformAdminHttpIntegrationTests,ModularityTests,OpenApiIntegrationTests,SubscriptionBillingMigrationTests,SubscriptionMigrationTests` : 25/26 réussis. Défaut SQL sur l’alias du mois corrigé ; relance plateforme en cours dans `.v46-platform-retest.log`.
- Génération OpenAPI depuis `Backend/target/groupia-openapi.json` puis `npm run api:generate:snapshot` : réussie. Aucun modèle généré édité manuellement.
- `npm run build` : réussi, avertissements existants de budgets SCSS et optional chaining. ESLint et Playwright ciblé relancés après ajout des écrans.
- Prototype : lecture intégrale HTML + captures locales. L'ouverture `file://` par le navigateur intégré a été refusée par sa politique de protocole ; aucune tentative de contournement.

## Garde-fous

## Checkpoint suivant — accueil, dépendances et préparation SasPay

- Accueil restructuré : en-tête compact, activité commerciale des deux modes, choix de période serveur 3/6/12 mois, deux cartes équivalentes, priorités et démarrage guidé. Le graphique ne donne plus une hauteur fictive aux valeurs nulles. **24 scénarios Chromium d’accueil réussis**, y compris thèmes, clavier, zoom 200 %, boutique changée pendant une réponse et perte de session. La liste des dernières commandes reste explicitement limitée aux groupages : la projection des commandes unifiées reste à réaliser.
- Précision des indicateurs plateforme : les nombres JSON non représentables exactement sont refusés avant affichage (tests ajoutés).
- CI du commit `400e05ad`, run `46818928198` : sécurité réussie ; frontend bloqué par l’avis critique cross-spawn GHSA-ghv9-86vm-4v8m ; backend échoué. Le lock npm est mis à jour **7.0.6 → 7.1.2**, sans élargir d’exception. Audit local ensuite réussi : **0 constat production, 9 modérés dans l’arbre complet, aucun high/critical**. Source : https://github.com/advisories/GHSA-ghv9-86vm-4v8m.
- Suite backend locale `verify` : **1609 tests, 0 assertion échouée, 51 erreurs** toutes dans le setup de `MerchantSettlementIntegrationTests` (nouvelle FK `platform_admin_grants` non incluse dans le TRUNCATE de la base de test). Fixture corrigée explicitement ; **51/51 tests de versements réussis** après correction (`.v46-settlement-retest.log`). Un nouveau verify complet reste obligatoire.
- Secours e-mail : politique backend désactivée par défaut, référence d’accord fournisseur et vraie adresse obligatoires à l’activation, domaines de démonstration refusés, cible abonnement exclue. Injection uniquement dans le payload sortant, aucune mutation des coordonnées/snapshots. Contrôles précoces de PaymentTransactions et DirectCustomerPaymentInitiation adaptés. Documentation `Backend/docs/saspay/TECHNICAL_EMAIL_V46.md`. Tests ciblés en cours dans `.v46-email-tests.log` (session 66502). Aucun secret/adresse réelle configuré.
- Le client public doit encore recevoir une capacité limitée et demander l’e-mail avant le récapitulatif si le secours est désactivé. Ce branchement n’est pas terminé. Aucun accord écrit SasPay n’a été supposé.
- Derniers changements après `400e05ad` encore locaux : accueil + tests, politique e-mail + tests, fixture backend, lock npm, précision plateforme, rapport. Les relire avec `git diff`, vérifier les exécutions en cours, puis committer/pousser sur la même PR #109.
- Tests frontend après ces changements : **55 fichiers / 562 tests réussis**, ESLint réussi. Tests ciblés secours/SasPay/Modulith : **57/57 réussis**, dont 37 intégrations SasPay, 15 contrats HTTP hébergés et 2 tests de politique. `.v46-audit-details.json` est une sortie locale non destinée à Git ; les références utilisateur `docs/ux-reference/` restent non suivies et intactes.
- Suite navigateur complète lancée : `.v46-full-e2e.log`, session exec **43858**. Les captures générées par les tests historiques se trouvent aussi dans `Frontend/docs/product-ux-v2/captures/` (sorties locales ignorées). Conserver les preuves pertinentes sous `docs/ux/evidence/` avant une nouvelle exécution.

Aucun paiement réel, retrait réel, déploiement, fusion ou modification du `.env`. Les seuils et autorisations financières restent sous contrôle serveur. L'accord écrit SasPay sur l'adresse commune, les reçus et la confidentialité reste un prérequis externe ; aucun accord supposé.

## Reprise

### Checkpoint du 2 décembre — implémentation effective, non terminée

- Thèmes Graphite/Terracotta communs, typographie système, dimensions et surfaces V4.6. Navigation mobile Accueil / Commandes / Ventes / Finances / Menu ; hub `/app/ventes` ; création rapide offre directe ajoutée.
- Nouveau module fermé `platform`, migration additive 066 et ADR `Backend/docs/architecture-platform-read-model.md`. Projections SQL versionnées explicitement publiées par les modules propriétaires. Aucun changement de table historique métier.
- API `/api/platform/admin/access`, `/overview`, `/organizations`, `/organizations/{id}`, `/subscriptions`, `/subscriptions/analytics`. Pagination, recherche littérale, filtres bornés, instant serveur, snapshot REPEATABLE READ, périodes futures séparées, revenu brut SaaS corroboré par facture/période/paiement affecté. MRR et revenu net explicitement indisponibles quand non prouvés.
- Grants révocables `PLATFORM_READ` indépendants des boutiques, flag désactivé par défaut, audit append-only, limite atomique 120 lectures/minute/acteur. Aucun grant créé. MFA récente exigée en production ; le login actuel ne la produit pas, donc administration production fermée. Intégration MFA complète toujours à réaliser/valider.
- Shell `/administration` et pages Vue d’ensemble / Boutiques / Abonnements / Incidents / Comptabilité connectés aux API. Ancienne console incidents conservée. Données de lecture invalidées aux changements de session, états chargement/erreur/vide. L’accès financier SasPay reste distinct du grant plateforme.
- Tests ajoutés : sécurité HTTP, révocation, boutiques sans transactions, droits actifs/futurs/suspendus, recettes vérifiées, filtres, limite et MFA refusée ; Playwright responsive 320/390/768/1440 clair/sombre avec données synthétiques uniquement dans les tests.
- Checkpoint publié : commit `400e05ad`, PR unique en brouillon [#109](https://github.com/ErenZone01/groupia-ai/pull/109). Continuer sur cette branche et cette PR. Ne pas prétendre que GitHub Actions ou le périmètre complet sont validés. Les autres lots de la matrice restent à implémenter, pas seulement à tester.

Résultats du checkpoint : `PlatformAdminHttpIntegrationTests` **5/5**, Angular **54 fichiers / 560 tests réussis**, ESLint réussi, Chromium **19/19 scénarios ciblés réussis** (navigation + administration). Les captures 1440 clair et 320 sombre ont été inspectées. Localisation française des nombres et présentation des cinq destinations admin à 320 px améliorées après inspection ; relance visuelle dédiée dans `.v46-admin-visual-retest.log`. Migrations historiques 001–022 intactes, contrôle `check_migrations.py` réussi.

La suite backend complète est lancée dans `.v46-backend-verify.log` (session exec 22424). Ne pas modifier les migrations sources pendant cette exécution. Lire son résultat avant de conclure. Tests globaux Playwright, Firefox/WebKit, CI GitHub, MFA réelle et autres lots encore non validés.

Prochaine reprise : consulter `.v46-backend-verify.log` et `.v46-admin-visual-retest.log`, corriger leurs échecs, conserver des captures réelles dans un dossier de preuves, puis poursuivre accueil/commandes unifiées/catalogue/parcours publics/fallback SasPay et autres lots. Ne pas arrêter après ce checkpoint. Les tests de navigation ont été adaptés aux cinq nouvelles destinations. Pour l’e-mail de secours, la préparation doit aussi tenir compte du contrôle précoce dans `PaymentTransactions` (vers ligne 309), des contrôles de `DirectCustomerPaymentInitiation`, et de l’exclusion explicite des abonnements ; un simple changement dans le provider serait insuffisant.

Lire ce rapport, `git status`, le diff et les journaux `.v46-*.log` (locaux, non destinés à Git). Reprendre les lots non validés de la matrice, sans recréer une branche/PR ni activer un fournisseur. Actualiser ce fichier à chaque checkpoint. Les succès de l'ancienne PR #108 ne sont pas présentés comme des tests de cette refonte.
