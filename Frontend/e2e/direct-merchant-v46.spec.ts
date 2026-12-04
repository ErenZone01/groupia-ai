import { expect, test } from '@playwright/test';
import { mockApi, noOverflow, product, productId, session, variantId } from './api-mock';

const secondVariant = '33333333-3333-4333-8333-333333333334';
const publicIdentifier = '77777777-7777-4777-8777-777777777777';
for (const theme of ['light', 'dark']) {
  test(`vente directe V4.6 : lot atomique, reprise et archivage — ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: theme === 'light' ? 390 : 1280, height: 900 });
    await page.addInitScript(value => localStorage.setItem('groupia.theme', value), theme);
    await session(page);
    const state = await mockApi(page);
    state.products[0] = { ...product, variants: [
      { id: variantId, active: true, attributes: { Couleur: 'Noir' }, canonicalVariantKey: 'noir' },
      { id: secondVariant, active: true, attributes: { Couleur: 'Beige' }, canonicalVariantKey: 'beige' },
    ] };
    let store = { publicIdentifier, displayName: 'Boutique du Soleil', currency: 'XOF', offers: [] as Record<string, any>[] };
    const commands: { key: string; body: any }[] = [];
    await page.route('**/api/organizations/*/direct-store**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname;
      const reply = (body: unknown) => route.fulfill({ json: body });
      if (path.endsWith('/delivery-policy')) return reply({ mode: 'DISABLED', allowedRegions: [], version: 0 });
      if (path.endsWith('/shipping-fees')) return reply({ regionFeesXof: {}, version: 0 });
      if (path.endsWith('/offers/batch')) {
        const body = req.postDataJSON(), key = req.headers()['idempotency-key'];
        commands.push({ key, body });
        if (commands.length === 1) {
          store = { ...store, offers: body.offers.map((row: any, index: number) => ({
            ...row, id: '88888888-8888-4888-8888-88888888888' + index, productId,
            productName: product.name, attributes: { Couleur: index === 0 ? 'Noir' : 'Beige' },
            priceXof: row.priceXof, published: true, publicationStatus: 'PUBLISHED', archived: false,
            version: 0, stockVersion: 0, stockAvailable: row.available, usable: true, imageUrl: null,
          })) };
          return route.abort('failed');
        }
        expect(commands[1]).toEqual(commands[0]);
        return reply(store);
      }
      if (path.endsWith('/archive') || path.endsWith('/restore')) {
        const archived = path.endsWith('/archive');
        const offer = store.offers.find(o => path.includes(o.id))!;
        expect(req.postDataJSON()).toEqual({ version: offer.version });
        Object.assign(offer, { archived, published: false, publicationStatus: archived ? 'ARCHIVED' : 'HIDDEN', version: offer.version + 1 });
        return reply(store);
      }
      return reply(store);
    });
    await page.goto('/app/vente-directe');
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    const batch = page.locator('g-direct-batch-publisher');
    await batch.getByLabel('Couleur : Noir', { exact: true }).check();
    await batch.getByLabel('Couleur : Beige', { exact: true }).check();
    await batch.getByLabel('Prix commun (F CFA)').fill('8500');
    await batch.getByRole('button', { name: 'Appliquer aux options' }).click();
    await expect(batch.getByRole('button', { name: 'Vérifier le lot (2)' })).toBeDisabled();
    await batch.getByLabel('Gestion du stock').nth(0).selectOption('LIMITED');
    await batch.getByLabel('Quantité disponible').fill('4');
    await batch.getByLabel('Gestion du stock').nth(1).selectOption('UNLIMITED');
    await batch.getByRole('button', { name: 'Vérifier le lot (2)' }).click();
    await expect(batch.getByText('2 option(s) prête(s)')).toBeVisible();
    await batch.getByRole('button', { name: 'Confirmer et publier le lot' }).click();
    await expect(batch.getByRole('alert')).toContainText('Réponse non reçue');
    await page.reload();
    await batch.getByRole('button', { name: 'Reprendre le même lot' }).click();
    await expect(page.getByText('Lot enregistré. Retrouvez les offres et leur état actuel ci-dessous.')).toBeVisible();
    expect(commands).toHaveLength(2);
    const offers = page.locator('.product-offers');
    await expect(offers).toHaveCount(1);
    await offers.locator('summary.product-summary').click();
    await expect(offers.locator('article')).toHaveCount(2);
    await offers.getByText('Gérer cette option', { exact: true }).first().click();
    await offers.getByRole('button', { name: 'Archiver', exact: true }).first().click();
    await page.getByRole('button', { name: 'Confirmer l’archivage' }).click();
    await expect(page.getByText('Offre archivée. Les commandes et réservations sont conservées.', { exact: true })).toBeVisible();
    await page.getByLabel('État des offres').selectOption('ARCHIVED');
    await expect(offers.locator('article')).toHaveCount(1);
    if (await offers.getAttribute('open') === null) await offers.locator('summary.product-summary').click();
    await expect(offers.getByText('Archivée', { exact: true })).toBeVisible();
    await expect(offers.getByText('4 disponible(s)', { exact: true })).toBeVisible();
    await noOverflow(page);
    await offers.locator('summary.product-summary').click();
    await page.getByLabel('État des offres').selectOption('ALL');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `../docs/ux/evidence/direct-merchant-angular-${theme}.png`, fullPage: true });
  });
}
