# Recette Angular avec un backend PostgreSQL réel

Prérequis Windows : PowerShell 7 (`pwsh`), Java 21, Maven wrapper, Docker Desktop, dépendances npm verrouillées installées, Chromium Playwright installé. Les ports loopback 8082 et 4202 doivent être libres. Ne jamais pointer ce scénario vers une application déployée ou une base existante.

Depuis `Frontend` :

```powershell
npx playwright test --config playwright.local-backend.config.ts
```

Cette configuration démarre `Backend/tools/start-isolated-browser-backend.ps1` et Angular, attend la santé HTTP du serveur, puis exécute `e2e-local-backend/commerce.spec.ts`. Elle refuse de réutiliser un serveur déjà en écoute. Le backend utilise `TestGroupiaApplication` et une nouvelle base PostgreSQL Testcontainers. Le profil `isolated-tests` exclut le `.env` local ; les clés JWT/refresh sont aléatoires, limitées au processus et jamais imprimées. Devtools est désactivé pour éviter un redémarrage pendant une compilation indépendante.

Tous les transports de paiement, retrait, notification et géocodage sont explicitement désactivés, de même que les médias externes et l’écriture de checkout direct. L’abonnement est appliqué avec l’essai réel. La recette ne crée que des comptes, boutiques, produits et groupages synthétiques. Elle publie des offres sur cette base jetable, règle une politique de livraison, vérifie sa persistance, consulte les vitrines anonymes et révoque réellement la session.

Les réponses API ne sont jamais simulées par ce test. Un filtre navigateur bloque les destinations externes et les POST financiers ; leur nombre doit rester nul. Aucun appel à un fournisseur, paiement ou retrait réel n’est nécessaire. Les captures ne contiennent que des données de recette. Les traces sont désactivées pour éviter de conserver les réponses d’authentification, même synthétiques.

Playwright arrête ses processus serveur à la fin. En cas d’interruption forcée, arrêter uniquement les processus créés pour cette recette et laisser Testcontainers/Ryuk nettoyer leurs conteneurs ; ne jamais arrêter les autres services de travail.

## Navigateurs secondaires

La configuration habituelle garde Chromium et le pipeline CI existant. La configuration séparée suivante utilise les mêmes scénarios et les vrais écrans Angular avec Firefox et WebKit :

```powershell
npx playwright test --config playwright.cross-browser.config.ts
```

On peut lui passer une liste de fichiers de test pour une passe ciblée. Les résultats sont isolés dans `test-results-cross-browser`, et ceux du backend réel dans `test-results-local-backend`. Ne pas lancer deux suites utilisant 4201/4300 simultanément et ne pas modifier Angular pendant une suite navigateur.
