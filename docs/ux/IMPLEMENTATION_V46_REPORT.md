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

Aucun paiement réel, retrait réel, déploiement, fusion ou modification du `.env`. Les seuils et autorisations financières restent sous contrôle serveur. L'accord écrit SasPay sur l'adresse commune, les reçus et la confidentialité reste un prérequis externe ; aucun accord supposé.

## Reprise

### Checkpoint du 2 décembre — implémentation effective, non terminée

- Thèmes Graphite/Terracotta communs, typographie système, dimensions et surfaces V4.6. Navigation mobile Accueil / Commandes / Ventes / Finances / Menu ; hub `/app/ventes` ; création rapide offre directe ajoutée.
- Nouveau module fermé `platform`, migration additive 066 et ADR `Backend/docs/architecture-platform-read-model.md`. Projections SQL versionnées explicitement publiées par les modules propriétaires. Aucun changement de table historique métier.
- API `/api/platform/admin/access`, `/overview`, `/organizations`, `/organizations/{id}`, `/subscriptions`, `/subscriptions/analytics`. Pagination, recherche littérale, filtres bornés, instant serveur, snapshot REPEATABLE READ, périodes futures séparées, revenu brut SaaS corroboré par facture/période/paiement affecté. MRR et revenu net explicitement indisponibles quand non prouvés.
- Grants révocables `PLATFORM_READ` indépendants des boutiques, flag désactivé par défaut, audit append-only, limite atomique 120 lectures/minute/acteur. Aucun grant créé. MFA récente exigée en production ; le login actuel ne la produit pas, donc administration production fermée. Intégration MFA complète toujours à réaliser/valider.
- Shell `/administration` et pages Vue d’ensemble / Boutiques / Abonnements / Incidents / Comptabilité connectés aux API. Ancienne console incidents conservée. Données de lecture invalidées aux changements de session, états chargement/erreur/vide. L’accès financier SasPay reste distinct du grant plateforme.
- Tests ajoutés : sécurité HTTP, révocation, boutiques sans transactions, droits actifs/futurs/suspendus, recettes vérifiées, filtres, limite et MFA refusée ; Playwright responsive 320/390/768/1440 clair/sombre avec données synthétiques uniquement dans les tests.
- Aucune PR ni commit de checkpoint créé à ce stade. Ne pas prétendre que GitHub Actions ou le périmètre complet sont validés. Les autres lots de la matrice restent à implémenter, pas seulement à tester.

Résultats du checkpoint : `PlatformAdminHttpIntegrationTests` **5/5**, Angular **54 fichiers / 560 tests réussis**, ESLint réussi, Chromium **19/19 scénarios ciblés réussis** (navigation + administration). Les captures 1440 clair et 320 sombre ont été inspectées. Localisation française des nombres et présentation des cinq destinations admin à 320 px améliorées après inspection ; relance visuelle dédiée dans `.v46-admin-visual-retest.log`. Migrations historiques 001–022 intactes, contrôle `check_migrations.py` réussi.

La suite backend complète est lancée dans `.v46-backend-verify.log` (session exec 22424). Ne pas modifier les migrations sources pendant cette exécution. Lire son résultat avant de conclure. Tests globaux Playwright, Firefox/WebKit, CI GitHub, MFA réelle et autres lots encore non validés.

Prochaine reprise : consulter `.v46-backend-verify.log` et `.v46-admin-visual-retest.log`, corriger leurs échecs, conserver des captures réelles dans un dossier de preuves, puis poursuivre accueil/commandes unifiées/catalogue/parcours publics/fallback SasPay et autres lots. Ne pas arrêter après ce checkpoint. Les tests de navigation ont été adaptés aux cinq nouvelles destinations. Pour l’e-mail de secours, la préparation doit aussi tenir compte du contrôle précoce dans `PaymentTransactions` (vers ligne 309), des contrôles de `DirectCustomerPaymentInitiation`, et de l’exclusion explicite des abonnements ; un simple changement dans le provider serait insuffisant.

Lire ce rapport, `git status`, le diff et les journaux `.v46-*.log` (locaux, non destinés à Git). Reprendre les lots non validés de la matrice, sans recréer une branche/PR ni activer un fournisseur. Actualiser ce fichier à chaque checkpoint. Les succès de l'ancienne PR #108 ne sont pas présentés comme des tests de cette refonte.
