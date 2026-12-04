import { expect, test } from '@playwright/test';

test('backend PostgreSQL réel : compte, boutique, catalogue, groupage, vitrine et livraison', async ({ page }, info) => {
  // No route.fulfill and no fabricated authentication. Every API response comes from Spring Boot.
  // Guard against accidental external navigation; local fixture has all payment/transports off.
  const financialWrites: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return route.abort('blockedbyclient');
    if (route.request().method() === 'POST' && /payment|payout|subscription\/(start|pay|renew)/i.test(url.pathname)) {
      financialWrites.push(url.pathname);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 960 });
  const suffix = String(Date.now()).slice(-7);
  const phone = '+22177' + suffix;
  const password = 'Recette locale Groupia ' + suffix + '!';
  await page.goto('/inscription');
  await page.getByLabel('Prénom', { exact: true }).fill('Recette');
  await page.getByLabel('Nom', { exact: true }).fill('Locale');
  await page.getByLabel('Date de naissance').fill('1994-05-12');
  await page.getByLabel('Numéro de téléphone').fill(phone);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click();
  await expect(page).toHaveURL(/\/connexion/);
  await expect(page.getByLabel('Numéro de téléphone')).toHaveValue(phone);
  await expect(page.getByLabel('Mot de passe', { exact: true })).toHaveValue('');
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page.getByLabel('Nom de la boutique')).toBeVisible();
  await page.getByLabel('Nom de la boutique').fill('Recette locale ' + suffix);
  await page.getByRole('button', { name: 'Créer ma boutique' }).click();
  await expect(page.getByRole('heading', { name: 'Bonjour Recette', exact: true })).toBeVisible();

  await page.goto('/app/products');
  await page.getByRole('button', { name: 'Ajouter un produit', exact: true }).click();
  await page.getByLabel('Nom du produit').fill('Article de recette locale');
  await page.getByLabel('Description (facultative)').fill('Produit synthétique sur une base jetable.');
  await page.getByRole('button', { name: 'Créer le produit', exact: true }).click();
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Article de recette locale' })).toBeVisible();

  await page.goto('/app/groupages/nouveau');
  await page.getByLabel('Titre', { exact: true }).fill('Groupage de recette locale');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Tarification de la livraison').selectOption('FIXED');
  await page.getByLabel('Tarif de livraison (F CFA)').fill('2000');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Produit et variante').selectOption({ label: 'Article de recette locale · Standard' });
  await page.getByLabel('Prix dans ce groupage (F CFA)').fill('5000');
  await page.getByRole('button', { name: 'Ajouter au groupage', exact: true }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: 'Publier le groupage', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/groupages\/[0-9a-f-]{36}/);
  await expect(page.getByRole('heading', { name: 'Groupage de recette locale', exact: true })).toBeVisible();
  await page.getByText('Aperçu et lien public', { exact: true }).click();
  const groupPublic = await page.getByRole('link', { name: 'Voir comme une cliente' }).getAttribute('href');
  expect(groupPublic).toMatch(/^\/public\/groupages\/[^/]+$/);
  await page.screenshot({ path: info.outputPath('real-groupage-desktop.png'), fullPage: true });

  await page.goto('/app/vente-directe');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).first().click();
  await expect(page.getByLabel('Lien permanent de votre boutique')).toHaveValue(/\/v\//);
  const directPublic = await page.getByLabel('Lien permanent de votre boutique').inputValue();
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByText('Ajout unitaire en brouillon', { exact: true }).click();
  await page.getByLabel('Produit et variante').selectOption({ label: 'Article de recette locale · Standard' });
  await page.getByLabel('Prix fixe en F CFA').fill('8500');
  await page.getByRole('button', { name: 'Ajouter en brouillon' }).click();
  await page.locator('summary.product-summary').click();
  await page.getByText('Gérer cette option', { exact: true }).click();
  await page.getByRole('button', { name: 'Publier', exact: true }).click();
  await expect(page.getByText('Publiée', { exact: true })).toBeVisible();

  await page.goto('/app/boutique/livraison');
  await page.getByRole('radio', { name: /Seulement certaines régions/ }).check();
  await page.getByRole('checkbox', { name: 'Dakar', exact: true }).check();
  await page.getByRole('button', { name: 'Enregistrer les zones' }).click();
  await expect(page.getByText('Zones de livraison enregistrées.')).toBeVisible();
  await page.locator('#shipping-rate-Dakar').fill('1500');
  await page.getByRole('button', { name: 'Enregistrer les frais' }).click();
  await expect(page.getByText('Frais de livraison enregistrés.')).toBeVisible();
  await page.reload();
  await expect(page.locator('#shipping-rate-Dakar')).toHaveValue('1500');
  await page.goto('/app/profil');
  await expect(page.locator('g-account-page dd')).toHaveText(['Recette', 'Locale']);
  await page.locator('g-account-page').getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/connexion/);
  // Public reads work after the real session has been revoked.
  await page.goto(groupPublic!);
  await expect(page.getByRole('heading', { name: 'Groupage de recette locale', exact: true })).toBeVisible();
  await page.goto(directPublic);
  await expect(page.getByRole('heading', { name: 'Article de recette locale', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Zones de livraison de la boutique' })).toContainText('Dakar');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('groupia.theme', 'dark'); });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: info.outputPath('real-public-direct-mobile.png'), fullPage: true });
  expect(financialWrites).toEqual([]);
  expect(errors).toEqual([]);
});
