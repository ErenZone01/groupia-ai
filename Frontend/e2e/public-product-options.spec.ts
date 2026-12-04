import { test, expect } from '@playwright/test';
import { noOverflow, publicId, productId } from './api-mock';

for (const mode of ['DIRECT', 'GROUPING'] as const) {
  for (const theme of ['light', 'dark']) {
    test(`fiche produit ${mode} ${theme} : options progressives, offre exacte et quantité`, async ({ page }, testInfo) => {
      await page.setViewportSize(theme === 'dark' ? { width: 390, height: 844 } : { width: 1280, height: 900 });
      await page.addInitScript(t => { localStorage.setItem('groupia.theme', t); }, theme);
      const variants = [
        { id: 'black-m', attributes: { Couleur: 'Noir', Taille: 'M' }, stock: 3, price: 2500 },
        { id: 'white-l', attributes: { Couleur: 'Blanc', Taille: 'L' }, stock: 2, price: 3000 },
      ];
      await page.route('**/api/**', route => {
        const path = new URL(route.request().url()).pathname;
        expect(route.request().headers()['authorization']).toBeUndefined();
        const reply = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
        if (path === '/api/auth/refresh') return reply({}, 401);
        if (path.endsWith('/delivery-policy')) return reply({ mode: 'DISABLED', allowedRegions: [], version: 1 });
        if (path === '/api/public/direct-stores/' + publicId) return reply({
          publicIdentifier: publicId, displayName: 'Boutique du Soleil', currency: 'XOF',
          offers: variants.map(o => ({ id: o.id, productId, variantId: o.id, priceXof: o.price,
            productName: 'Chemise en lin', description: 'Une coupe légère et confortable.', attributes: o.attributes,
            published: true, usable: true, version: 1, stockAvailable: o.stock, imageUrl: null })),
        });
        if (path === '/api/public/groupings/' + publicId) return reply({
          publicIdentifier: publicId, title: 'La sélection du Soleil', status: 'OPEN', orderable: true, currency: 'XOF',
          shippingTerms: { shippingCollectionMode: 'AFTER_FINAL_ASSESSMENT' },
          offers: variants.map(o => ({ offerId: o.id, productId, productVariantId: o.id, unitPrice: o.price,
            priceRevision: 1, active: true, currency: 'XOF',
            catalog: { productName: 'Chemise en lin', productDescription: 'Une coupe légère et confortable.', attributes: o.attributes, usable: true } })),
        });
        return reply({ code: 'UNEXPECTED_TEST_REQUEST' }, 404);
      });
      const root = mode === 'DIRECT' ? '/v/' + publicId : '/public/groupages/' + publicId;
      await page.goto(root);
      await expect(page.getByRole('heading', { name: 'Chemise en lin' })).toHaveCount(1);
      await page.getByRole('link', { name: 'Choisir les options' }).click();
      await expect(page).toHaveURL(root + '/produits/' + productId);
      await expect(page.getByRole('button', { name: 'M', exact: true })).toBeDisabled();
      await page.getByRole('button', { name: 'Noir', exact: true }).click();
      await expect(page.getByRole('button', { name: 'L', exact: true })).toBeDisabled();
      await page.getByRole('button', { name: 'M', exact: true }).click();
      await page.getByRole('button', { name: 'Augmenter la quantité' }).click();
      await expect(page.getByRole('button', { name: /Ajouter au panier/ })).toContainText(/5\s?000/);
      await noOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`product-${mode}-${theme}.png`), fullPage: true });
      await page.getByRole('button', { name: /Ajouter au panier/ }).click();
      await expect(page.getByRole('link', { name: 'Mon panier (2)' })).toBeVisible();
      if (mode === 'GROUPING') {
        const carts = await page.evaluate(() => JSON.parse(sessionStorage.getItem('groupia.carts')!));
        expect(carts[publicId][0].offer.offerId).toBe('black-m');
        expect(carts[publicId][0].quantity).toBe(2);
      } else {
        await expect(page.getByRole('button', { name: 'Augmenter la quantité' })).toBeDisabled();
      }
      await page.getByRole('button', { name: 'Blanc', exact: true }).click();
      await expect(page.getByRole('button', { name: /Ajouter au panier/ })).toBeDisabled();
      await expect(page.getByRole('button', { name: 'M', exact: true })).toBeDisabled();
    });
  }
}
