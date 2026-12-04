import { expect, test } from '@playwright/test';
import { groupId, mockApi, noOverflow, session, variantId, publicProductImage } from './api-mock';

for (const status of ['DRAFT', 'OPEN'] as const) {
  for (const [width, height, theme] of [
    [360, 780, 'light'],
    [390, 844, 'dark'],
    [1280, 900, 'light'],
  ] as const) {
    test(`détail V4.6 ${status}, ${width}px ${theme} : compact et actions utiles`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript((value) => localStorage.setItem('groupia.theme', value), theme);
      await session(page);
      const state = await mockApi(page, { status });
      state.groups[0].closesAt = '2026-11-01T10:30:00Z';
      await page.goto('/app/groupages/' + groupId);

      const hero = page.locator('.detail-hero');
      await expect(hero.getByRole('heading', { name: 'Les essentiels de la rentrée' })).toBeVisible();
      await expect(hero.locator('.detail-meta')).toContainText('10:30');
      await expect(hero.locator('.detail-meta')).toContainText('1 offre(s)');
      await expect(page.getByRole('tab', { name: 'Suivi', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tab', { name: 'Dossier', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Offres', exact: true })).toHaveCount(0);
      await expect(page.locator('g-logistics-panel, g-merchant-funds-panel, g-completion-panel')).toHaveCount(0);
      if (status === 'OPEN') {
        await expect(page.getByRole('button', { name: 'Partager', exact: true })).toBeVisible();
        await page.getByText('Aperçu et lien public', { exact: true }).click();
        await expect(page.getByRole('link', { name: 'Voir comme une cliente' })).toBeVisible();
        await expect(page.getByLabel('Lien public du groupage')).toHaveValue(/public\/groupages/);
        await page.getByRole('button', { name: 'Clôturer la collecte' }).click();
        await expect(page.getByRole('group', { name: 'Confirmation de fermeture' })).toBeVisible();
        await page.getByRole('button', { name: 'Annuler', exact: true }).click();
        await expect(page.getByRole('group', { name: 'Confirmation de fermeture' })).toHaveCount(0);
      } else {
        await expect(page.getByRole('button', { name: 'Publier le groupage' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Partager', exact: true })).toHaveCount(0);
      }
      await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); window.scrollTo(0, 0); });
      await page.screenshot({ path: info.outputPath(`suivi-v46-${status}-${width}-${theme}.png`), fullPage: true });
      await page.getByRole('tab', { name: 'Dossier', exact: true }).click();
      await expect(page.getByRole('tab', { name: 'Offres', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Commandes', exact: true })).toBeVisible();
      await page.getByRole('tab', { name: 'Infos' }).click();
      const shipping = page.locator('.shipping-summary');
      await expect(shipping.getByRole('heading', { name: 'Livraison' })).toBeVisible();
      await expect(shipping.locator('dt')).toHaveText(['Transport', 'Tarification', 'Perception', 'Tarif']);
      await expect(shipping).toContainText('Bateau');
      await expect(page.locator('.info-description .preserve')).not.toBeVisible();
      await page.locator('.info-description summary').click();
      await expect(page.locator('.info-description .preserve')).toBeVisible();
      await expect(page.locator('.settings-disclosure')).toBeVisible();
      await noOverflow(page);
      await page.screenshot({ path: info.outputPath(`detail-v2-${status.toLowerCase()}-${width}-${theme}.png`), fullPage: true });
    });
  }
}

for (const [status, expected, absent] of [
  ['CLOSED', ['Fournisseur', 'Finances'], ['Transport', 'Retraits', 'Bilan']],
  ['SUPPLIER_ORDERED', ['Fournisseur', 'Transport', 'Finances'], ['Retraits', 'Bilan']],
  ['IN_TRANSIT', ['Fournisseur', 'Transport', 'Finances'], ['Retraits', 'Bilan']],
  ['ARRIVED', ['Transport', 'Retraits', 'Finances'], ['Bilan']],
  ['DISTRIBUTING', ['Retraits', 'Bilan', 'Finances'], []],
  ['COMPLETED', ['Retraits', 'Bilan', 'Finances'], []],
  ['CANCELLED', ['Offres', 'Commandes', 'Infos'], ['Fournisseur', 'Transport', 'Finances']],
] as const) {
  test(`détail V4.6 ${status} : sections adaptées sans surcharge`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await session(page);
    await mockApi(page, { status });
    await page.goto('/app/groupages/' + groupId);
    await expect(page.getByRole('tab', {name:'Suivi', exact:true})).toHaveAttribute('aria-selected','true');
    await page.getByRole('tab', {name:'Dossier', exact:true}).click();
    for (const label of expected) await expect(page.getByRole('tab', { name: label })).toBeVisible();
    for (const label of absent) await expect(page.getByRole('tab', { name: label })).toHaveCount(0);
    await expect(page.locator('g-logistics-panel, g-merchant-funds-panel, g-completion-panel')).toHaveCount(0);
    await noOverflow(page);
  });
}

test('détail V4.6 : anciens liens, navigation au clavier et retour', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await session(page);
  await mockApi(page, { status: 'OPEN' });
  await page.goto('/app/groupages/' + groupId + '?tab=overview');
  await expect(page.getByRole('tab', { name: 'Infos' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Infos' }).focus();
  await page.keyboard.press('Home');
  await expect(page.getByRole('tab', { name: 'Offres' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: 'Tous les groupages' }).click();
  await expect(page).toHaveURL(/\/app\/groupages$/);
  await noOverflow(page);
});

test('liste V4.6 : filtre global et résultat vide explicite', async ({ page }) => {
  await session(page);
  const state = await mockApi(page, { status: 'OPEN' });
  await page.goto('/app/groupages');
  await expect(page.getByRole('link', { name: 'Voir le groupage Les essentiels de la rentrée' })).toBeVisible();
  await page.getByLabel('Étape du groupage').selectOption('COMPLETED');
  await expect(page.getByText('Aucun groupage à cette étape', { exact: true })).toBeVisible();
  await expect(page.getByText('Votre premier groupage vous attend', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Voir tous les groupages', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Voir le groupage Les essentiels de la rentrée' })).toBeVisible();
  expect(state.calls.filter((call) => call.path.endsWith('/grouping-campaigns'))).toHaveLength(3);
  await noOverflow(page);
});

test('détail V4.6 : miniatures et longue liste sans défilement initial', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await session(page);
  const state = await mockApi(page, { status: 'OPEN' });
  state.groups[0].offers = Array.from({ length: 9 }, (_, i) => ({
    id: 'offre-' + i, productVariantId: variantId, commercialLabel: 'Chemise ' + (i + 1),
    unitPrice: 5000, currency: 'XOF', active: true, version: 1, priceRevision: 1,
    images: [{ thumbnailUrl: publicProductImage, displayUrl: publicProductImage, position: 0 }],
  }));
  await page.goto('/app/groupages/' + groupId + '?tab=products');
  const offers = page.locator('.offer-list .product');
  await expect(offers).toHaveCount(4);
  expect(state.calls.some((call) => /\/products(?:\/|$)|\/product-media/.test(call.path))).toBe(false);
  await expect(offers.first().getByRole('img', { name: 'Chemise 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Voir toutes les offres (9)' }).click();
  await expect(offers).toHaveCount(9);
  await page.getByRole('button', { name: 'Réduire la liste' }).click();
  await expect(offers).toHaveCount(4);
  await noOverflow(page);
});
