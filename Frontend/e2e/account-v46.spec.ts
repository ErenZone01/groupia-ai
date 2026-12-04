import { expect, Page, test } from '@playwright/test';
import { mockApi, noOverflow, session, shopId } from './api-mock';

async function setup(page: Page) {
  await session(page);
  const state = await mockApi(page, { multiple: true });
  await page.route('**/api/organizations/*/direct-store', route => route.fulfill({ json: {
    publicIdentifier: '77777777-7777-4777-8777-777777777777', displayName: 'La vitrine du Soleil', currency: 'XOF', offers: [],
  } }));
  return state;
}

for (const [width, theme] of [[320, 'light'], [390, 'dark'], [768, 'light'], [1440, 'light']] as const) {
  test(`compte V4.6 : paramètres, profil et aide ${width} ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(value => localStorage.setItem('groupia.theme', value), theme);
    const state = await setup(page);
    await page.goto('/app/parametres');
    const content = page.locator('g-account-page');
    await expect(content.getByRole('heading', { name: 'Paramètres' })).toBeVisible();
    await content.getByLabel('Apparence').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await content.getByLabel('Apparence').selectOption(theme);
    await noOverflow(page);
    if (width === 390 || width === 1440) await page.screenshot({ path: info.outputPath(`settings-${width}-${theme}.png`), fullPage: true });
    await content.getByRole('link', { name: /Mon profil/ }).click();
    await expect(content.getByRole('heading', { name: 'Mon profil' })).toBeVisible();
    await expect(content.locator('dd')).toHaveText(['Awa', 'Diop']);
    await expect(content.getByRole('textbox')).toHaveCount(0);
    await expect(content.getByText('Consultation uniquement')).toBeVisible();
    await noOverflow(page);
    await content.getByRole('link', { name: 'Consulter l’aide' }).click();
    await content.getByText('Un paiement reste à vérifier', { exact: true }).click();
    await expect(content.getByText(/Ne demandez pas un deuxième paiement/)).toBeVisible();
    await expect(content.getByRole('link', { name: 'Consulter les encaissements' })).toHaveAttribute('href', '/app/paiements');
    await expect(content.getByText(/Le canal d’assistance n’est pas encore renseigné/)).toBeVisible();
    await expect(content.locator('a[href^="mailto:"],a[target="_blank"]')).toHaveCount(0);
    await noOverflow(page);
    expect(state.calls.filter(call => call.method !== 'GET' && !call.path.startsWith('/api/auth/'))).toEqual([]);
  });
}

test('profil : erreur récupérable puis vraie déconnexion', async ({ page }) => {
  await setup(page);
  let failed = true;
  await page.route('**/api/auth/me', route => failed
    ? route.fulfill({ status: 503, json: {} })
    : route.fulfill({ json: { firstName: 'Awa', lastName: 'Diop' } }));
  await page.goto('/app/profil');
  const content = page.locator('g-account-page');
  await expect(content.getByRole('alert')).toBeVisible();
  failed = false;
  await content.getByRole('button', { name: 'Réessayer' }).click();
  await expect(content.locator('dd')).toHaveText(['Awa', 'Diop']);
  const logout = page.waitForRequest(request => request.url().endsWith('/api/auth/logout') && request.method() === 'POST');
  await content.getByRole('button', { name: 'Se déconnecter' }).click();
  await logout;
  await expect(page).toHaveURL(/\/connexion/);
  await expect(content).toHaveCount(0);
});

test('boutique : vitrine réelle, accès livraison et changement de contexte', async ({ page }) => {
  await setup(page);
  await page.goto('/app/boutique');
  const content = page.locator('g-boutique-page');
  await expect(content.getByRole('heading', { name: 'Boutique du Soleil' })).toBeVisible();
  await expect(content.getByLabel('Lien public')).toHaveValue(/\/v\/77777777-7777-4777-8777-777777777777$/);
  await expect(content.getByRole('link', { name: 'Voir la vitrine' })).toHaveCount(0);
  await expect(content.getByRole('link', { name: /Livraison et tarifs/ })).toHaveAttribute('href', '/app/boutique/livraison');
  await content.getByLabel('Changer de boutique').selectOption('77777777-7777-4777-8777-777777777777');
  await expect(page).toHaveURL(/\/app\/accueil$/);
  await page.goto('/app/boutique');
  await expect(content.getByRole('heading', { name: 'Deuxième boutique' })).toBeVisible();
  await expect(content.getByRole('heading', { name: 'Boutique du Soleil' })).toHaveCount(0);
});

test('livraison partagée : versions, tarif vide, conflit et données rechargées depuis Vente directe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  let policy = { mode: 'SELECTED', allowedRegions: ['Dakar', 'Thiès'], version: 4 };
  let fees = { regionFeesXof: { Dakar: 1500 } as Record<string, number>, version: 8 };
  let conflict = false;
  const writes: unknown[] = [];
  await page.route('**/api/organizations/*/direct-store/delivery-policy', route => {
    expect(new URL(route.request().url()).pathname).toContain(shopId);
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      writes.push(body);
      if (conflict) return route.fulfill({ status: 409, json: { detail: 'Les zones ont été modifiées. Rechargez la page.' } });
      expect(body.version).toBe(policy.version);
      policy = { ...body, version: policy.version + 1 };
    }
    return route.fulfill({ json: policy });
  });
  await page.route('**/api/organizations/*/direct-store/shipping-fees', route => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      writes.push(body); expect(body.version).toBe(fees.version);
      fees = { ...body, version: fees.version + 1 };
    }
    return route.fulfill({ json: fees });
  });
  await page.goto('/app/boutique/livraison');
  const content = page.locator('g-delivery-settings');
  await expect(content.locator('#shipping-rate-Dakar')).toHaveValue('1500');
  await expect(content.locator('#shipping-rate-Thiès')).toHaveValue('');
  await content.locator('#shipping-rate-Thiès').fill('2500');
  await content.getByRole('button', { name: 'Enregistrer les frais' }).click();
  await expect(content.getByRole('status')).toHaveText('Frais de livraison enregistrés.');
  expect(fees.regionFeesXof).toEqual({ Dakar: 1500, 'Thiès': 2500 });
  await content.getByRole('radio', { name: /Pas de livraison/ }).check();
  await expect(content.locator('#shipping-rate-Dakar')).toHaveCount(0);
  await content.getByRole('button', { name: 'Enregistrer les zones' }).click();
  await expect(content.getByRole('status')).toHaveText('Zones de livraison enregistrées.');
  expect(policy.mode).toBe('DISABLED');
  conflict = true;
  await content.getByRole('radio', { name: /Toutes les régions/ }).check();
  await content.getByRole('button', { name: 'Enregistrer les zones' }).click();
  await expect(content.getByRole('alert')).toBeVisible();
  await content.getByRole('button', { name: 'Recharger les paramètres' }).click();
  await expect(content.getByRole('radio', { name: /Pas de livraison/ })).toBeChecked();
  await noOverflow(page);
  await page.goto('/app/vente-directe');
  await page.getByRole('button', { name: 'Livraison', exact: true }).click();
  await expect(content.getByRole('radio', { name: /Pas de livraison/ })).toBeChecked();
  expect(writes).toHaveLength(3);
});
