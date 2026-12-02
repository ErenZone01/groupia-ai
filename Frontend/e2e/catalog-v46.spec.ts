import { expect, test } from '@playwright/test';
import { mockApi, noOverflow, session } from './api-mock';

test('catalogue global : pagination, recherche hors première page et aucune lecture par produit', async ({ page }, info) => {
  await session(page);
  const state = await mockApi(page);
  const original = structuredClone(state.products[0]);
  state.products = Array.from({ length: 41 }, (_, index) => ({ ...structuredClone(original),
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(index).padStart(12, '0'),
    name: `Article ${String(index).padStart(2, '0')}`,
    createdAt: '2026-11-01T00:00:00Z',
  }));
  await page.goto('/app/products');
  await expect(page.locator('.catalog-product')).toHaveCount(20);
  await expect(page.getByText('Page 1 sur 3')).toBeVisible();
  await page.screenshot({ path: info.outputPath('catalogue-global-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: 'Suivant', exact: true }).click();
  await expect(page.getByText('Page 2 sur 3')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Rechercher un produit', exact: true }).fill('Article 40');
  await expect(page.locator('.catalog-product h3')).toHaveText('Article 40');
  expect(state.calls.filter(c => /\/products\/[^/]+$/.test(c.path) && !c.path.endsWith('/search'))).toHaveLength(0);
  await page.getByRole('searchbox', { name: 'Rechercher un produit', exact: true }).fill('Aucun résultat');
  await expect(page.getByRole('heading', { name: 'Aucun produit correspondant' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Rechercher un produit', exact: true })).toBeEnabled();
});

for (const [width, theme] of [[320, 'dark'], [1440, 'light']] as const) {
  test(`options V4.6 : combinaisons, exception et unités ${width} ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(value => localStorage.setItem('groupia.theme', value), theme);
    await session(page);
    const state = await mockApi(page);
    await page.goto('/app/products');
    await page.getByRole('button', { name: 'Ajouter un produit', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Ajouter un produit', exact: true });
    await form.getByLabel('Nom du produit').fill('Sandales artisanales');
    await form.getByRole('button', { name: 'Ajouter une option', exact: true }).click();
    for (const value of ['Noir', 'Beige']) {
      await form.getByLabel('Valeur de l’option 1', { exact: true }).fill(value);
      await form.getByRole('button', { name: 'Ajouter la valeur à l’option 1' }).click();
    }
    await form.getByRole('button', { name: 'Ajouter une option', exact: true }).click();
    for (const value of ['S', 'M']) {
      await form.getByLabel('Valeur de l’option 2', { exact: true }).fill(value);
      await form.getByRole('button', { name: 'Ajouter la valeur à l’option 2' }).click();
    }
    await expect(form.getByRole('checkbox')).toHaveCount(4);
    await form.getByRole('checkbox', { name: 'Beige / M', exact: true }).uncheck();
    await expect(form.getByRole('heading', { name: '3 combinaison(s) retenue(s)' })).toBeVisible();
    await form.locator('summary').click();
    await form.getByLabel('Unité de vente').first().selectOption('PAIR');
    await form.getByLabel('SKU (facultatif)').first().fill('SAN-N-S');
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath(`catalog-options-${width}-${theme}.png`), fullPage: true });
    await form.getByRole('button', { name: 'Créer le produit', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Gestion des images du produit' })).toBeVisible();
    const creation = state.calls.find(c => c.method === 'POST' && c.path.endsWith('/products'));
    expect(creation?.body.variants).toHaveLength(3);
    expect(creation?.body.variants[0]).toMatchObject({ attributes: { color: 'Noir', size: 'S' }, saleUnit: 'PAIR', sku: 'SAN-N-S' });
    expect(creation?.body.variants.some((v: any) => v.attributes.color === 'Beige' && v.attributes.size === 'M')).toBe(false);
    expect(creation?.body).not.toHaveProperty('price');
  });
}

test('variantes existantes : édition et désactivation conservent ID et version', async ({ page }) => {
  await session(page);
  const state = await mockApi(page);
  const product = state.products[0];
  const id = product.variants![0].id;
  const version = product.version ?? 0;
  const writes: { url: string; body: any }[] = [];
  await page.route('**/products/*/variants/**', async route => {
    const body = route.request().postDataJSON();
    writes.push({ url: route.request().url(), body });
    expect(body.version).toBe(product.version);
    if (route.request().url().endsWith('/deactivate')) product.variants![0].active = false;
    else Object.assign(product.variants![0], body.variant);
    product.version = (product.version ?? 0) + 1;
    await route.fulfill({ json: product });
  });
  await page.goto('/app/products');
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Modifier un produit', exact: true });
  await dialog.getByRole('button', { name: 'Modifier cette variante' }).click();
  await dialog.getByLabel('SKU (facultatif)').fill('CH-LIN-01');
  await dialog.getByLabel('Unité de vente').selectOption('SET');
  await dialog.getByRole('button', { name: 'Enregistrer la variante', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Modifier cette variante' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Désactiver', exact: true }).click();
  await expect(dialog.getByRole('region', { name: 'Confirmer la désactivation' })).toBeVisible();
  expect(writes).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Confirmer la désactivation', exact: true }).click();
  await expect(dialog.getByText('Inactive', { exact: true })).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[0].url).toContain('/variants/' + id);
  expect(writes[0].body).toMatchObject({ version, variant: { sku: 'CH-LIN-01', saleUnit: 'SET' } });
  expect(writes[1].body.version).toBe(version + 1);
  expect(product.variants![0].id).toBe(id);
});

test('catalogue : une réponse tardive ne remplace pas la recherche courante', async ({ page }) => {
  await session(page);
  await mockApi(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => release = resolve);
  let received!: () => void;
  const requested = new Promise<void>(resolve => received = resolve);
  await page.route('**/products/search?*', async route => {
    if (new URL(route.request().url()).searchParams.get('query') !== 'Ancien') return route.fallback();
    received(); await pending;
    await route.fulfill({ json: { items: [{ id: 'old', name: 'Ancien résultat privé' }], totalElements: 1, allCount: 1 } });
  });
  await page.goto('/app/products');
  await page.getByRole('searchbox', { name: 'Rechercher un produit', exact: true }).fill('Ancien');
  await requested;
  await page.getByRole('searchbox', { name: 'Rechercher un produit', exact: true }).fill('Inexistant');
  await expect(page.getByRole('heading', { name: 'Aucun produit correspondant' })).toBeVisible();
  release();
  await expect(page.getByText('Ancien résultat privé')).toHaveCount(0);
});
