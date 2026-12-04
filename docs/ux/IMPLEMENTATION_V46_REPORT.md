# Groupia V4.6 — implémentation, vérification et reprise

## État de la mission

**Mission en cours, périmètre complet non livré.** Conserver la PR en brouillon.
Branche unique : `codex/groupia-v46-full-refactor`.
PR unique : [#109](https://github.com/ErenZone01/groupia-ai/pull/109).
Base : `5d74f7a6f3ddeb2059371c34900484fb9ad9ca9b`.
Les trois références V4.6 ont été lues intégralement, ainsi que Backend/AGENTS.md. Les captures fournies ont été examinées ; le dossier utilisateur `docs/ux-reference/` reste intact et non suivi.

## Reprise prioritaire — 4 décembre, après 17:20 UTC

État local supplémentaire, après les résultats de 08:20 ci-dessous :

- La suite Chromium complète a terminé à **441/443 réussis** (`.v46-complete-frontend-e2e.log`). Deux contrôles de confidentialité après déconnexion confondaient la classe `.metrics` de la nouvelle illustration de connexion avec celle du cockpit. Le composant illustratif utilise désormais `.preview-metrics`. **31/31 tests ciblés réussis**, dont les deux scénarios, dans `.v46-final-regressions-e2e.log`. Aucune assertion de confidentialité supprimée.
- La suite backend complète après migration 069 a terminé à **1 647 tests, 0 échec d’assertion, 51 erreurs de préparation** (`.v46-complete-backend-test.log`). Un seul nettoyage de fixture utilisait une liste explicite sans `CASCADE` et omettait la nouvelle table. Ajout de `grouping_creation_receipts` à cette liste, sans modifier la contrainte métier. **Les 51 scénarios financiers réussissent maintenant** (`.v46-creation-fixture-fix.log`, fin 17:18 UTC). Le `verify` conditionnel n’avait pas été lancé après cet échec ; nouvelle suite complète encore nécessaire.
- La passe de reprise Angular précédente a donné **30/32**, les deux échecs étant des anciennes fixtures qui ne couvraient pas le nouveau GET de vitrine depuis Ma boutique. Fixture corrigée ; ces scénarios ont ensuite passé dans la suite complète. Les trois nouveaux tests de perte de réponse/création/publication/stockage passent.
- La première recette avec serveur réel a échoué parce que le processus démarré à 08:22 n’était plus actif lors de la reprise à 17:13. Elle ne constitue pas une validation réelle. Le démarrage est désormais reproductible via `playwright.local-backend.config.ts` et `Backend/tools/start-isolated-browser-backend.ps1`, avec attente de santé, refus d’un serveur préexistant et arrêt automatique. Voir `LOCAL_BROWSER_RECIPE.md`.
- En cours : recette backend réel **session 39818**, `.v46-real-browser.log` ; Firefox/WebKit **session 28764**, `.v46-cross-browser.log`. Ne pas modifier Angular pendant ces suites. La configuration de recette réelle démarre Maven avant l’application ; attendre son démarrage avant une autre compilation/test Maven.

Les modifications de ce lot restent locales à cet instant. Préparer un commit cohérent sur la branche existante, puis pousser dans PR109 et contrôler le nouveau SHA. Les références utilisateur et `.v46-audit-details.json` ne font pas partie du lot. La matrice ci-dessous doit être relue à la lumière de ces résultats ; une CI verte sur `4b62523e` ne valide pas les nouveaux fichiers.

À 17:23 UTC : **recette backend réel réussie (1 scénario complet, 24,2 s, 2,3 min avec démarrage)**, `.v46-real-browser.log`. Inscription/session, boutique, produit, création/publication groupage, vitrine directe, politique/frais de livraison persistés, profil, déconnexion et vitrines anonymes validés contre Spring Boot/PostgreSQL, sans réponses API simulées ni appels financiers. Captures inspectées : `real-groupage-desktop.png`, `real-public-direct-mobile.png`. La seconde révèle encore le bandeau vert historique de la vitrine directe et a été prise avant l’attente complète du catalogue après rechargement : **harmonisation publique et capture définitive à terminer**, après la suite mult navigateur active.

Outils : `python tools/check_migrations.py` réussi (22 migrations gelées inchangées), 91 tests Python réussis. La commande `tools/scan_secrets.py` a été interrompue sans rapport validé après constat qu’elle appelait le même montage Docker Gitleaks précédemment refusé par la revue automatique ; ne pas la relancer sous une autre forme. Le contrôle sécurité GitHub sera vérifié sur le nouveau SHA. Nouvelle suite backend complète **session 83844**, `.v46-complete-backend-retest.log`, puis `.v46-complete-backend-verify.log` seulement si `test` réussit.

### Résultats acquis avant 08:20 UTC

La mission reste en cours. Dernier SHA publié : `4b62523ec7e5c5a9d811c7d12b87e6063de7f28c`, même branche et PR109 en brouillon. **CI complète verte sur ce SHA**, run `47253693365` : sécurité, backend et frontend terminés avec succès, contrôlés via l’API GitHub. Les sections de reprise plus anciennes ci-dessous sont historiques.

Résultats acquis :

- Backend complet Groupages/Finances : **1 642 tests réussis**, puis **1 642 tests réussis dans `verify`**, aucun échec/erreur/skipped. Journaux `.v46-finance-full-backend-test.log` et `.v46-finance-full-backend-verify.log` ; fins respectives à 03:04 et 03:26 UTC. Ces suites précèdent la nouvelle migration 069.
- Auth/abonnement/finances : **41 tests navigateur réussis** (`.v46-auth-subscription-e2e.log`), incluant le scénario de solde négatif corrigé. Auth desktop en deux espaces, mobile compact, téléphone prérempli après inscription, aucun mot de passe conservé ; abonnement Aperçu/Factures avec prix/permissions/échéances réels. Captures inspectées dans `evidence/auth-v46-*` et `evidence/subscription-v46-*`.
- Compte/boutique/livraison : **22 tests navigateur réussis** (`.v46-account-e2e.log`), comprenant les sept nouveaux scénarios compte, navigation mobile/desktop et vente directe existante. Paramètres, profil lecture seule depuis `/auth/me`, FAQ, déconnexion réelle, assistance configurable mais volontairement sans coordonnées inventées. Boutique réelle et composant unique de livraison versionnée, partagé avec Vente directe. Voir `ACCOUNT_SUPPORT_CONFIGURATION.md`.
- Angular après les derniers changements et régénération du contrat : **595 tests réussis**, lint réussi (`.v46-recovery-unit.log`, `.v46-recovery-lint.log`). La première compilation a révélé un contrat OpenAPI trop strict sur l’en-tête facultatif : corrigé côté serveur puis régénéré, sans modification manuelle du code généré. Une attente de navigation et deux échappements de regex du lint ont également été corrigés.
- Création de groupage idempotente : **70 tests backend ciblés réussis**, puis **18 tests de contrat/architecture réussis** après correction OpenAPI (`.v46-grouping-creation-backend.log`, `.v46-grouping-creation-contract.log`). Migration additive `069-grouping-creation-receipts.sql`, reçu atomique, verrou PostgreSQL, replay dans l’état courant, droits et abonnement préservés. Voir `Backend/docs/architecture-grouping-creation-recovery.md`.

Travaux locaux non encore publiés à cet instant : tout le lot Auth/Abonnement/Compte/Livraison et la reprise Groupage (backend + Angular + tests). Le wizard persiste la commande avant envoi, restitue une action explicite après rechargement et ne republie pas un groupage déjà ouvert. **Suite navigateur de reprise en cours**, session `31137`, journal `.v46-recovery-e2e.log` : ne pas annoncer son résultat avant le bilan final, ni modifier Angular pendant cette exécution.

Backend local réel en démarrage : session `65220`, port loopback `8082`, Testcontainers jetable, profil `isolated-tests` excluant `.env`, paiements/retraits/notifications désactivés, journal `.v46-real-backend.log`. Avant la recette, vérifier son démarrage et l’isolation ; désactiver devtools et explicitement les flags média/abonnement avant une nouvelle compilation Maven. Aucun appel financier réel autorisé.

À poursuivre : finaliser et publier ce lot après validation ; recette Angular avec backend réel, navigateurs Firefox/WebKit, comparaison Statistiques et détails restants à V4.6 ; nouvelle suite backend complète après migration 069, suite frontend complète, scan outils/migrations/dépendances et CI sur le prochain SHA. Conserver les références utilisateur non suivies, ne pas ajouter `.v46-audit-details.json`. Ne pas conclure à une mission terminée sur la seule base de ces checkpoints.

Commits publiés :
- `400e05ad` : socle graphique/navigation et administration globale sécurisée.
- `229e6592e83e3c39886212c21b25c295f3a9c932` : accueil, précision des indicateurs, dépendance corrigée, préparation e-mail SasPay et fixture financière.
- `6ed56bedef8a79911a4f46377ad276d0b433bbe7` : catalogue global, options et variantes, statistiques consolidées vente directe/groupage. CI complète verte.
- `6ce071804727ebc79ea2f6fb3efb81630c3c8589` : commandes centralisées et indicateurs financiers vérifiés ; publié dans #109. CI run `47041261464` : sécurité, backend et frontend tous réussis (vérification API des trois jobs terminés).

**Checkpoint du 3 décembre :** commandes centralisées implémentées, 94 tests backend et 572 tests Angular réussis ; navigateur : 28/29 à la première passe, sélecteur du lien de retour corrigé, puis 8/8 pour la liste centrale, détail direct, retour, réponses tardives, clavier et zoom 200 % à 320px. Captures Angular clair/sombre inspectées.

Commits supplémentaires publiés : `68025435370064547adeeb28932ba0dd454a220e` — accueil unifié, fiches produit publiques, politique e-mail et récapitulatif/paiement hébergé groupage ; `b912eae5e2ca792b33dbf157e35361bd325453c0` — checkout direct hébergé et correction CI. Les trois jobs CI de b912eae5 sont verts (run 47086542412).

Dernier checkpoint publié : **defc83f1e01c94ac5862ea3484a2028d2dc0dc3c** — vente directe par produit, publication atomique et idempotente, archivage et galerie. Même branche/PR109, toujours en brouillon.

## Historique de reprise — 4 décembre 2026, avant 03:26 UTC

Les modifications Groupages et Finances ci-dessous sont locales, après `defc83f1`, non encore publiées. Les checkpoints antérieurs restent des preuves historiques, pas une validation du diff actuel.

- Groupages : Suivi/Dossier, neuf statuts, anciens liens, recherche globale du sélecteur, filtre serveur de liste, projection catalogue/médias en une réponse, protection des réponses tardives boutique/session. **66 tests backend réussis** (`.v46-groupage-contract-backend.log`). **592 tests Angular réussis** avant le lot Finances. Navigateur : 69/70 (`.v46-groupage-final-e2e.log`) ; dernière fixture fournisseur encore branchée sur l’ancien média, corrigée ensuite et en cours de relance. Captures réellement rendues et inspectées : `evidence/groupage-suivi-mobile-dark.png`, `evidence/groupage-suivi-desktop-light.png`.
- Finances : refonte locale Aperçu/Encaissements/Retraits, détail des sources repliable, réserves/écarts séparés, limites SasPay issues de `payoutPolicy`, frais/net/expiration réelle du devis, moyens de retrait configurés et vérification encore disponible lorsque l’envoi est fermé. Clé et marqueur de demande incertaine conservés en session avant envoi ; absence de stockage empêche l’envoi ; seule une résolution serveur permet de débloquer la source.
- Backend `payoutPolicy` : **77 tests ciblés réussis** (`.v46-payout-policy-backend.log`), dont limites pilote/générales, même budget journalier que la réservation, Modulith et OpenAPI. Client généré actualisé le 4 décembre. Aucun plafond ni flag LIVE augmenté. Voir `Backend/docs/architecture-merchant-payout-policy.md`.
- Angular : première passe Finances **595 tests réussis** et lint réussi. Relance après derniers garde-fous : session **47251**, journaux `.v46-finance-final-{lint,unit}.log`, puis `.v46-finance-e2e.log`. Ne pas modifier Angular pendant la phase navigateur.
- Suite backend complète : session **43251**, `.v46-finance-full-backend-test.log`, puis `verify` conditionnel dans `.v46-finance-full-backend-verify.log`. **Pas encore de verdict complet.** La passe intermédiaire Groupages du 3 décembre a été interrompue pour intégrer le contrat Finances avant validation finale ; elle ne remplace pas cette suite.
- Revue automatique indisponible le 3 décembre en fin de session (quota) : régénération non exécutée à cet instant, reprise avec succès le 4 décembre. Le refus distinct du scan Gitleaks local reste inchangé.

À 02:41 UTC : **595 tests Angular et lint réussis ; navigateur 34/35** (`.v46-finance-final-unit.log`, `.v46-finance-final-lint.log`, `.v46-finance-e2e.log`). La fixture fournisseur corrigée passe. Le sélecteur du scénario de solde négatif visait le doublon replié au lieu de l’alerte visible ; correctif publié, relance requise. Les captures Finances mobile sombre et ordinateur clair ont été inspectées et conservées sous `evidence/finances-mobile-dark.png` et `evidence/finances-desktop-light.png`. Build production réussi pendant cette suite (avertissements CSS existants, seuils non augmentés). Suite backend complète toujours en cours, pas de verdict annoncé.

Checkpoint publié : `b74948e622ba982a147d8b945744216bd09285e3`, puis correctif navigateur `4b62523e` sur la même branche/PR109. Le résultat ci-dessus corrige la première lecture du journal avant son bilan final.

Prochaines actions : terminer la suite backend, publier ce checkpoint dans la même branche/PR109, puis poursuivre abonnement/auth/paramètres/statistiques, parcours réels backend local, Firefox/WebKit et CI complète. Le wizard conserve un risque de création ambiguë après perte de la toute première réponse ; traiter la reprise sans créer de doublon. Ne pas marquer la mission terminée.

## Matrice de couverture

| Lot | Implémentation actuelle | Travail obligatoire restant |
| --- | --- | --- |
| Socle et navigation | Graphite/Terracotta, deux thèmes, navigation mobile Accueil / Commandes / Ventes / Finances / Menu, hub Ventes, création rapide directe | Harmoniser toutes les pages et vérifier les navigateurs secondaires |
| Accueil | Activité serveur 3/6/12 mois, ventes d’articles et commandes confirmées, deux modes de vente, priorités et démarrage ; dernières commandes directes et groupages via /commerce/orders (91 tests navigateur réussis) | Priorités exhaustives : l’aperçu actuel annonce explicitement ses 20 groupages |
| Statistiques | Écran branché sur analytics/business, périodes 3/6/12 mois, comparaison annuelle, heure de Dakar, absence de base/ventes explicite | Captures finales et navigateurs secondaires |
| Catalogue | Recherche/tri/pagination globaux, variantes incluses sans N+1, options/pastilles/combinaisons/exclusions, édition/désactivation versionnées | Validation navigateur en cours ; rapprochement visuel des fiches détaillées ; vérifier toutes les interactions et limites |
| Vente directe | Lot local : regroupement produit, statuts de publication séparés du stock, archivage/restauration versionnés, lot atomique idempotent, prix commun ajustable et stock explicite, catalogue recherché côté serveur sans N+1 | Validation navigateur et suites backend complètes en cours ; publication du checkpoint après validation |
| Groupages | Suivi/Dossier, neuf états, filtres serveur, projection produit/médias, recherche globale, protection du contexte ; reçu backend et reprise persistée du wizard après réponse perdue | Recette réelle et nouvelle suite backend complète après migration 069 |
| Commandes | Projection serveur unifiée type+ID, recherche/filtres/pagination globaux, indicateurs financiers canoniques distincts, liste Angular, retours aux filtres, détail direct en un clic ; anciennes routes conservées | Rapprocher les détails de la maquette ; accueil désormais synchronisé |
| Finances | Aperçu/Encaissements/Retraits, sources, devis, limites réelles, frais/net, réserves, historique et reprise persistée ; 41 scénarios auth/abonnement/finances validés ensemble | Navigateurs secondaires et nouvelle suite complète après correction de fixture |
| Public / panier / checkout | Produits regroupés par productId, fiches avec options progressives et quantités ; récapitulatif serveur et politique e-mail ; confirmation hébergée SasPay directe et groupage, reprise privée, clés persistées | Harmonisation livraison/GPS/manuel et validation navigateur avec backend réel |
| Retour / suivi / récupération | Parcours existants conservés | Vérification de la preuve serveur, polling borné, reprise et OTP selon V4.6 |
| Auth / boutique / profil / aide | Auth V4.6, préremplissage téléphone, onboarding réel ; Paramètres/Profil/Aide, lecture de profil, déconnexion et vitrine réelles, livraison partagée et versionnée | Recette avec backend réel ; coordonnées d’assistance authentiques à fournir avant lancement |
| Abonnement marchand | Aperçu/Factures, prix serveur, essai, J−7, périodes futures, contact facturation, tentative incertaine, permissions et restrictions commerciales conservés | Navigateurs secondaires et validation opérationnelle fournisseur |
| Administration | Shell distinct, boutiques globales, SaaS, abonnements, incidents et comptabilité | Revue visuelle finale ; intégration MFA réelle avant accès production |
| Secours e-mail SasPay | Politique backend préparée, désactivée par défaut | Accord fournisseur écrit et adresse réellement contrôlée avant activation ; capacité publique limitée et saisie avant récapitulatif implémentées |

## Modifications backend

### Administration globale

Nouveau module fermé `platform`, migration additive 066 et ADR `Backend/docs/architecture-platform-read-model.md`.
Contrats SQL de lecture versionnés publiés par les modules propriétaires ; aucune modification des migrations historiques.

Endpoints `/api/platform/admin/access`, `/overview`, `/organizations`, `/organizations/{id}`, `/subscriptions`, `/subscriptions/analytics`.
Lecture REPEATABLE READ, filtres bornés, pagination stable, dates Dakar, instant serveur, boutiques sans activité incluses.
Périodes payées futures séparées des droits actuels. Revenu SaaS uniquement corroboré par facture, période et paiement affecté et vérifié ; fonds des commerçants exclus.
MRR et revenu net renvoyés indisponibles avec explication quand les données ne permettent pas de les prouver. Cohorte d’essai définie explicitement.

Grant révocable `PLATFORM_READ`, contrôle de compte actif, indépendant du rôle boutique, flag fermé par défaut.
Audit append-only, limite atomique de lectures et réponses no-store. Aucun grant créé.
En production, MFA récente exigée ; le login actuel ne l’émet pas : l’administration production reste donc fermée.
Les droits de console financière SasPay restent séparés du grant plateforme.

### Catalogue (publié dans 6ed56bed)

Endpoint additif `GET /api/organizations/{organizationId}/products/search`, ancien endpoint conservé.
Paramètres query, status, sort, page, size. Recherche littérale sur nom, description, SKU et valeurs JSON des variantes, y compris au-delà de la première page.
Tri RECENT / OLDEST / NAME / VARIANTS avec identifiant de départage. Statistiques de statut sur tous les résultats de recherche.
Snapshot REPEATABLE READ ; pagination des identifiants avant lecture groupée des variantes, sans pagination Hibernate d’une collection chargée par jointure.
Permission VIEW_CATALOG exigée avant lecture. Contrat OpenAPI généré depuis le backend testé, puis client Angular régénéré.
Aucune modification des identifiants, prix d’offres ou snapshots historiques.

### Commandes centralisées

Migration additive 067 : vues publiées par les propriétaires grouping et directsales. Endpoint privé `GET /api/organizations/{organizationId}/commerce/orders`, permission VIEW_ORDERS, no-store, transaction REPEATABLE READ. Union des deux activités, identité type+ID, recherche littérale référence/client/produit/SKU/campagne avant pagination, filtres commerciaux/remise/campagne/dates Dakar, tri stable et compteurs par activité.

Contrat public intermodule `MerchantOrderPayments` : lecture groupée des obligations, tentatives et revues, réutilisant PaymentRisk et PaymentDashboardPolicy. Un règlement sans preuve canonique reste à vérifier. Transport distinct du paiement initial, dettes remplacées exclues sauf incident persistant ; aucune donnée de facturation abonnement exposée. Le détail groupage utilise désormais cette même lecture plutôt que de déduire « payé » du statut commercial.

Angular : trois onglets, lignes compactes client/montant/statuts, miniatures chargées par lot, recherche globale temporisée, filtres dans l’URL et restauration après détail, invalidation des réponses dépassées et changement de boutique/session. Nouvelle URL additive de détail direct ; actions métier existantes et confirmations conservées. Les montants non représentables exactement par JavaScript sont refusés. Les états de paiement sont affichés mais ne constituent pas encore un filtre global ; les filtres commerciaux et de remise sont disponibles.

### Préparation e-mail technique SasPay

`SaspayTechnicalEmailPolicy` avec flag désactivé, adresse et référence d’accord obligatoires pour activer.
Rejet des domaines de démonstration configurés dans la politique.
Autorisation uniquement ORDER / DIRECT_ORDER ; jamais SUBSCRIPTION_INVOICE.
Injection exclusivement dans le payload sortant du provider, sans persistance comme contact client ni modification des snapshots.
Contrôles précoces de PaymentTransactions et DirectCustomerPaymentInitiation adaptés.
Documentation : `Backend/docs/saspay/TECHNICAL_EMAIL_V46.md`.
Aucune adresse réelle ni preuve d’accord fournisseur configurée. La capacité publique ORDER/DIRECT_ORDER est implémentée et testée (57 tests backend). Le formulaire groupage est branché avant récapitulatif ; validation navigateur en cours. Le checkout direct reste à adapter.

### Statistiques commerciales consolidées

L’API historique n’additionnait que les groupages. Le nouveau contrat public `directsales::api/DirectSalesAnalytics` publie des agrégats mensuels autorisés, sans accès du module ordering aux tables privées directes.
L’accueil et les statistiques additionnent désormais les deux modes pour la période actuelle et la comparaison précédente. Les ventes directes sont comptées à leur date de confirmation, seulement dans les états commerciaux acceptés et avec une preuve immuable de règlement dont le montant et la devise correspondent au total accepté.
Les frais de service et de livraison ne sont jamais ajoutés aux ventes d’articles. Une jointure multiplicative ne peut pas doubler les commandes ; l’évolution vers préparation/remise/clôture ne change pas leur mois d’acceptation.

## Modifications Angular du catalogue (locales)

Le store lit une seule page complète serveur, invalide immédiatement les réponses anciennes aux changements de recherche/session/boutique et revient à la dernière page valide après archivage.
Les champs de recherche restent accessibles pendant le chargement et quand aucun résultat ne correspond.

La création utilise des dimensions d’options, valeurs en pastilles, produit cartésien limité à 100, cases à cocher pour exclure les combinaisons, puis SKU/unité/poids/volume avancés.
Le produit simple conserve la variante DEFAULT créée par le serveur ; le client ne fabrique aucune clé canonique ni identifiant persistant.
Édition et désactivation des variantes existantes par leurs identifiants et version de produit, confirmation avant désactivation ; rafraîchissement explicite après conflit.
Photos, ajout unitaire de variantes existant, archivage et restauration conservés.

## Résultats de vérification

### Lot public du 3 décembre (changements locaux)

- Accueil : `HomeStore` et `RecentOrders` lisent `/commerce/orders`, distinguent les deux activités et leurs statuts financiers. 91 scénarios navigateur réussis, `.v46-home-unified-e2e.log`.
- Identité publique : `PublicOfferView.productId` et `DirectStorefrontService.Offer.productId` proviennent du catalogue serveur. 74 tests backend réussis, `.v46-public-identities.log`.
- Fiches produit : `PublicProductPage` et `productGroups` regroupent par produit, jamais par nom. Options progressives, combinaisons absentes/épuisées désactivées, offre explicite quand plusieurs offres partagent les options, quantité bornée et panier isolé. Les prix et révisions restent revalidés au checkout. 577 tests Angular puis 35 scénarios Chromium réussis, `.v46-product-unit.log` et `.v46-product-e2e.log`.
- Politique publique de paiement : `PublicCheckoutPolicyController` expose uniquement les trois champs nécessaires au formulaire, conserve toutes les gates et refuse les abonnements. 57 tests backend réussis, `.v46-public-payment-policy.log`.
- Estimation groupage : `CheckoutService.preview` et `CheckoutAmounts` partagent le calcul avec la commande réelle. Aucun client, commande ou paiement créé par l’aperçu. 85 tests backend réussis, `.v46-checkout-preview.log`.
- Confirmation groupage : `CheckoutPage` affiche les frais réels avant la création, recueille l’accord explicite et l’e-mail en amont selon la politique. `HostedOrderCheckout` vérifie le suivi privé et le montant accepté, conserve l’idempotence et bloque les redirections en réconciliation ou avec montant incohérent. 581 tests Angular et lint réussis ; Chromium 23/24 puis relance après correction d’une attente de libellé historique. Les deux scénarios avec/sans e-mail et redirection hébergée ont réussi dès la première passe. **Relance finale : 32/32 réussis**, `.v46-public-final-e2e.log`, après correction du libellé et revue visuelle. Lint, build et 581 tests Angular réussis.
- Preuves Angular inspectées : `docs/ux/evidence/public-product-angular-mobile-dark.png`, `public-product-angular-desktop-light.png`, `grouping-checkout-angular-mobile-light.png`. Capture du récapitulatif rafraîchie après suppression du résumé redondant et ajout des options choisies.
- **Suite locale backend complète : `mvnw.cmd test` et `mvnw.cmd verify` réussis, chacun 1 634 tests sans échec**, journaux `.v46-public-backend-test.log` et `.v46-public-backend-verify.log`. Verify a terminé avec Spotless réussi. Session 77571 terminée.
- Vente directe : `DirectHostedCheckout` et le formulaire sont désormais modifiés localement pour demander l’e-mail avant récapitulatif, vérifier l’éligibilité financière et le montant, conserver la clé de paiement pour le suivi, et rediriger sans choix d’opérateur. La saisie manuelle de livraison garde sa validation préalable et ne promet pas un paiement immédiat. Quatre nouveaux tests unitaires et `direct-checkout-v46.spec.ts` ajoutés : **585 tests Angular**, lint et build réussis ; **20/20 Chromium**, dont les huit scénarios CI corrigés, puis **3/3** après harmonisation du récapitulatif direct. Capture réelle inspectée : `docs/ux/evidence/direct-checkout-angular-mobile-light.png`. Journaux `.v46-direct-final-{lint,unit,e2e}.log` et `.v46-direct-recap-e2e.log`.

| Vérification | Résultat constaté |
| --- | --- |
| Baseline Angular avant modifications | 54 fichiers / 559 tests réussis |
| Checkpoint 400e05ad : Angular | 54 fichiers / 560 tests ; lint et build réussis |
| Checkpoint 400e05ad : plateforme PostgreSQL/HTTP | 5/5 ; défaut initial d’alias SQL corrigé |
| Checkpoint 400e05ad : navigation + admin Chromium | 19/19 ; puis 9/9 de revue visuelle |
| Checkpoint 229e6592 : accueil Chromium | 24/24 |
| Checkpoint 229e6592 : Angular | 55 fichiers / 562 tests ; lint réussi |
| SasPay / secours / Modulith | 57/57, dont 37 intégrations SasPay et 15 contrats HTTP hébergés |
| Versements après correction de fixture FK | 51/51 |
| Verify local sur 229e6592 | **1 612 tests, 0 échec, 0 erreur** ; commande finale en échec de format car les nouveaux fichiers catalogue ont été écrits pendant son exécution |
| Catalogue + OpenAPI + Modulith local | **56/56 réussis**, dont 39 tests catalogue ; `.v46-catalog-tests.log` |
| Angular catalogue final | **57 fichiers / 567 tests réussis**, y compris invalidation et dernière page après mutation |
| Angular commandes centralisées | **58 fichiers / 572 tests réussis**, dont confidentialité, montants, retour aux filtres et cohérence du détail financier |
| Chromium commandes centralisées | 28/29 réussis puis **8/8 réussis** après correction d’un sélecteur de test ; transitions directes et annulations conservées, preuves visuelles dans docs/ux/evidence |
| Lint catalogue | Réussi après correction no-control-regex |
| Chromium complet sur checkpoint antérieur | **357 réussis / 46 échoués**, `.v46-full-e2e.log`, jamais présenté comme vert |
| Chromium de reprise | 127/133 réussis ; 6 erreurs de sélecteur/attente/capture corrigées ; **59/59 réussis** à la relance `.v46-catalog-retest.log` |
| Chromium complet sur 6ed56bed | **408/408 réussis**, `.v46-full-e2e-final.log`, avant le lot commandes centralisées |
| Commandes centrales + commandes historiques + OpenAPI + Modulith | **94/94 réussis**, `.v46-central-backend-final.log` ; première tentative : 4 erreurs de fixture Mockito corrigées, puis 5/5 à la relance ; erreur d’import Java du détail corrigée avant cette validation finale |
| Statistiques directes / consolidées | 26 tests réussis à la première passe ; 2 erreurs de fixture de remplacement de bean corrigées ; **2/2 réussis** à la relance, soit 28 scénarios validés ; Modulith et sécurité HTTP inclus |
| Audit npm après cross-spawn 7.1.2 | 0 constat production ; 9 modérés complets ; aucun high/critical |
| Migrations 001–022 / secrets | Contrôles locaux du premier checkpoint et CI sécurité réussis |

Analyse des 46 échecs Chromium : attentes du titre d’accueil et de son état vide à actualiser ; assertion historique de base 16px à adapter à la référence V4.6 14px tout en conservant zoom/reflow/cibles ; vrai contraste insuffisant de bordure corrigé en `#858b94` ; deux scénarios interrompus par l’overlay de compilation durant l’écriture des nouveaux composants, à rejouer.
Les références visuelles ne justifient aucune baisse du contraste requis. Les scénarios de clavier, cibles 44px, reflow et contraste restent actifs.

Le premier verify historique avait deux échecs de migrations à cause d’une ressource compilée antérieure à l’ajout de 066 ; relances réussies.
Le verify suivant avait 51 erreurs de setup de versements, causées par la nouvelle FK plateforme ; TRUNCATE de fixture explicitement corrigé et tests relancés.
Ces tentatives ne constituent pas des validations complètes réussies.

### GitHub Actions

Run `47141874853` sur **defc83f1** : sécurité réussie ; backend échoué sur l’assertion de migration DirectStockMigrationTests ; frontend **426/427**, le scénario mobile d’archivage filtrait avant confirmation serveur et retrouvait la carte repliée. Correctifs locaux : assertions explicites des quatre nouvelles colonnes, attente de confirmation avant filtrage et ouverture de la carte si nécessaire. Les 18 tests backend ciblés corrigés passent. Ne pas déclarer ce SHA vert.

Run `47086542412` sur **b912eae5e2ca792b33dbf157e35361bd325453c0** : **sécurité, backend et frontend tous réussis**, y compris verify, audit, lint, unitaires, build et suite Chromium complète. Vérifié par API des trois jobs. Ce commit publie le checkout direct hébergé et corrige les huit attentes d’URL du run précédent.

### Lot marchand direct en cours (3 décembre)

Cycle des offres et migration additive 068 : statut brouillon/publiée/masquée/archivée ; historique des anciennes offres non publiées explicitement inconnu. Archivage versionné sous verrou boutique, aucune libération de stock réservé ni modification financière ; restauration sans republication. Galerie publique issue uniquement des médias prêts. **28 tests backend réussis** (DirectStorefrontIntegrationTests, Modulith, OpenAPI), `.v46-direct-lifecycle-backend.log`.

Travail local suivant : création de lots atomiques de 1 à 100 variantes, stock limité/illimité explicite, empreinte SHA-256 et reçu d’idempotence conservés sur les offres. Une reprise restitue l’état actuel sans écraser une modification ultérieure du stock, prix ou statut. Tests ciblés en cours dans `.v46-direct-batch-backend.log` ; interface de publication multiple en cours. Ces changements ne sont pas encore publiés ni couverts par la CI verte ci-dessus.

Implémentation suivante terminée localement : sélection de plusieurs variantes, prix commun ajustable par option, stock explicitement limité ou illimité, récapitulatif avant envoi, commande persistée par session/boutique et reprise après réponse perdue. Offres regroupées par identifiant produit, filtres distincts de publication et d’épuisement, cartes repliables, archivage/restauration avec confirmation. Le catalogue d’ajout utilise la recherche globale avec variantes incluses, sans lecture produit par produit. Galerie directe publique étendue à toutes les images prêtes. Contrat détaillé dans `Backend/docs/architecture-direct-offer-lifecycle.md`.

Vérifications : **30 tests backend ciblés réussis** ; un test supplémentaire d’isolation inter-boutique est inclus dans les suites complètes en cours. **589 tests Angular et lint réussis** ; navigateur **5/5**, puis **11/11** après revue visuelle, incluant les galeries et options publiques directes/groupage. Journaux `.v46-direct-merchant-final-{unit,lint,e2e}.log`. Dernier ajustement visuel : panneaux ajout/livraison accessibles par boutons et masqués au repos ; **relance 5/5 réussie** dans `.v46-direct-merchant-compact-e2e.log`. Captures Angular clair mobile/sombre ordinateur inspectées, conservées dans `docs/ux/evidence/direct-merchant-angular-{light,dark}.png`.

Les **22 migrations figées** correspondent au baseline ; **91 tests Python des outils réussis**. Firefox et WebKit installés via Playwright, exécution multi-navigateurs encore à faire. Suites backend complètes en cours, session 66930, fichiers `.v46-direct-merchant-backend-test.log` puis `.v46-direct-merchant-backend-verify.log` : ne pas modifier Java pendant cette vérification. La migration 068 n’existait pas dans les exécutions complètes du checkpoint précédent.

Run `47047129620` sur **68025435370064547adeeb28932ba0dd454a220e** : backend et sécurité réussis ; audit npm/lint/unit/build frontend réussis ; Chromium **414/422**, huit échecs de la liste d’endpoints autorisés du test d’accueil. `/commerce/orders` ajouté localement à cette liste, relance en cours. Aucun échec de paiement ou de catalogue dans ce run.

Run `46818928198` sur 400e05ad : sécurité réussie ; frontend échoué sur vulnérabilité critique cross-spawn ; backend échoué sur fixture.
Correctifs publiés dans 229e6592.
Run `46892702646` sur 229e6592 : **backend et sécurité réussis** ; audit npm, lint, unitaires et build frontend réussis ; frontend final en échec sur les attentes navigateur, corrigées localement depuis.
Run `46997244630` sur **6ed56bedef8a79911a4f46377ad276d0b433bbe7** : **sécurité, backend et frontend tous réussis**, y compris verify, audit npm, lint, unitaires, build et suite Chromium complète. Vérification via API GitHub des trois jobs terminés. Le lot commandes centralisées écrit ensuite n'est pas encore couvert par ce run.
Avis corrigé : [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).
Ne pas prétendre que toute la PR est verte avant vérification du prochain commit.

## Écarts et validations avant production

- Tous les lots « restant » ci-dessus sont obligatoires, pas facultatifs.
- Administration production sans MFA réelle : fermée volontairement, non prête à ouvrir.
- E-mail partagé : accord écrit SasPay requis concernant destinataire, reçus et confidentialité ; jamais supposé par la présence d’une référence de configuration.
- Les cartes catalogue gardent pour le moment davantage d’actions visibles que la maquette ; rapprochement visuel à poursuivre.
- Couverture Firefox/WebKit et vérification des parcours complets avec backend local réel à terminer.
- Captures d’admin Angular conservées sous `docs/ux/evidence/`. Captures de catalogue en cours sous les sorties Playwright.
- Les screenshots historiques de tests dans `Frontend/docs/product-ux-v2/captures/` sont **suivis par Git** et ont été régénérés par la suite ; sauvegarder les preuves choisies puis ne conserver que les modifications intentionnelles.
- Les tickets #96, #84, #98 ont été consultés ; actualisation factuelle à effectuer après validation.

## Groupages — lot local du 3 décembre

Deux espaces Suivi/Dossier : actions principales fondées sur les neuf statuts réels, accès maintenu aux offres, commandes, fournisseur, transport, remises, finances, bilan et informations selon les règles existantes ; anciens liens de section conservés. Confirmation de clôture de collecte distincte de la terminaison définitive. Le store et les pages invalident les réponses tardives après changement de boutique/session ; deux tests unitaires dédiés. Le wizard conserve ses quatre étapes et ses règles de transport ; ses saisies sont réinitialisées au changement de contexte. Recherche de variantes sur tout le catalogue actif via l’endpoint global.

Contrat backend local en cours : OfferView expose identité produit, SKU, données catalogue et médias prêts en lectures groupées ; aucun prix commercial ni historique de commande n’est réécrit. Test d’intégration vérifie la conservation du prix et de l’identité après archivage catalogue. Validation et branchement Angular à terminer. Restent également le rapprochement visuel final, les filtres globaux de liste et la robustesse de création/reprise du wizard.

## Garde-fous

Aucun paiement ou retrait réel, déploiement production, fusion automatique ou modification du .env.
Aucun secret, adresse technique réelle ou grant administrateur ajouté.
Le scan local Gitleaks a été refusé par la revue automatique : montage de tous les fichiers du dépôt dans une image externe considéré comme risque d’exposition. Aucun contournement. Ce scan local reste non validé ; CI sécurité verte sur 6ed56bed, nouveau lot à contrôler après publication.
Les gates LIVE, réserves, preuves de paiement, arrondis et historiques financiers restent sous contrôle serveur.
Le refus d’ouverture file:// du prototype par le navigateur intégré a été respecté : source intégrale et captures locales examinées, pas de contournement.

## Historique de reprise au 3 décembre (supplanté par la reprise prioritaire ci-dessus)

1. Lire ce rapport, `git status` et les diff. Rester sur la branche et la PR indiquées.
2. Les relances catalogue (59/59), Angular (567), lint et statistiques directes sont terminées. **Ne plus modifier les sources Angular pendant une suite navigateur**, car le reload/overlay invalide ses résultats.
3. Captures des options, de la liste catalogue et de l’accueil réellement rendus dans Chromium inspectées ; preuves sélectionnées sous docs/ux/evidence.
4. Dernier commit publié **defc83f1e01c94ac5862ea3484a2028d2dc0dc3c**, même branche/PR109 en brouillon. CI run 47141874853 : sécurité réussie ; backend échoué sur DirectStockMigrationTests (comparaison historique ignorant les quatre colonnes ajoutées) ; frontend 426/427, attente trop rapide de l’archivage avant filtrage. Les deux correctifs sont locaux. Correctif migration : **18 tests backend réussis** dans .v46-direct-migration-fix.log. La suite complète précédente a été interrompue après cet échec (session 66930 terminée ; verify non lancé), elle doit être rejouée après les changements backend. Le lot groupages local introduit Suivi/Dossier, préservation des anciens liens ?tab=, invalidation de mutations après changement de boutique/session, remise à zéro du wizard, recherche catalogue globale. **591 tests Angular et lint réussis**. Premier navigateur bloqué par budget CSS 8 Ko ; styles devenus inutilisés supprimés sans augmenter le budget. Au 3 décembre 20:30 UTC : session **29912**, 83 scénarios navigateur dans .v46-groupage-e2e-retest.log ; ne pas éditer Angular pendant cette suite. Session **86830**, GroupingIntegrationTests/Modularity/OpenAPI dans .v46-groupage-contract-backend.log, nouveau OfferView enrichi productId/sku/catalog/images ; pas encore de client généré ni branchement frontend de ces champs. Attendre fin des deux suites, corriger leurs résultats, régénérer OpenAPI et remplacer le scan allProducts du détail par cette projection. Puis relancer les validations concernées, publier les correctifs et continuer tous les autres lots. Firefox/WebKit installés mais non exécutés. Revue automatique quota temporairement indisponible pendant la première relance du matin, résolue ; Gitleaks local refusé antérieurement reste non exécuté.
5. Poursuivre sans arrêt les commandes unifiées, vente directe, groupages, finances, public/checkout et tous les autres lots. Ne pas conclure après le catalogue.
6. Avant livraison : mvnw.cmd test + verify, Angular unit/lint/build, E2E complets, navigateurs, contrôle migrations/secrets et toutes les Actions sur le dernier SHA.
7. Fournir le rapport final uniquement en distinguant réalisé, testé, écart et prérequis externe.

Journaux `.v46-*.log` locaux non destinés à Git. `.v46-audit-details.json` est une sortie locale d’audit, pas un livrable. Préserver les références utilisateur non suivies.
