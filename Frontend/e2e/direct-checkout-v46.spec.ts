import { test, expect } from '@playwright/test';
import { publicId, productId, variantId, offerId, noOverflow } from './api-mock';

for (const available of [false, true]) {
  for (const emailRequired of available ? [true, false] : [true]) {
    test(`commande directe V4.6 : paiement ${available}, email requis ${emailRequired}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const drafts: any[] = [], payments: any[] = [];
      const base = '/api/public/direct-stores/' + publicId;
      const quote = { currency: 'XOF', displayName: 'Boutique Awa', goodsSubtotalXof: 8500,
        checkoutAvailable: available, draftCreationAvailable: true, lines: [{ offerId, variantId, quantity: 1,
          unitPriceXof: 8500, lineTotalXof: 8500, priceRevision: 1, productName: 'Sac en cuir', attributes: { Couleur: 'Noir' } }] };
      await page.route('**/api/**', route => {
        const req = route.request(), path = new URL(req.url()).pathname;
        expect(req.headers()['authorization']).toBeUndefined();
        const reply = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
        if (path === '/api/auth/refresh') return reply({}, 401);
        if (path === '/api/public/checkout/payment-policy') return reply({ provider: 'SASPAY', available, customerEmailRequired: emailRequired });
        if (path === base) return reply({ publicIdentifier: publicId, displayName: 'Boutique Awa', currency: 'XOF', offers: [{
          id: offerId, productId, variantId, priceXof: 8500, version: 1, published: true, usable: true,
          productName: 'Sac en cuir', attributes: { Couleur: 'Noir' }, stockAvailable: 4,
        }] });
        if (path === base + '/delivery-policy') return reply({ mode: 'DISABLED', allowedRegions: [], version: 1 });
        if (path === base + '/quote') return reply(quote);
        if (path === base + '/shipping-quote') return reply({ status: 'QUOTED', currency: 'XOF', region: null,
          locationVerification: 'NONE', goodsSubtotalXof: 8500, platformFeeXof: 300, shippingFeeXof: 0,
          totalXof: 8800, shippingQuoted: true, paymentAvailable: available });
        if (path === base + '/checkout') {
          drafts.push(req.postDataJSON());
          expect(req.headers()['idempotency-key']).toBeTruthy();
          expect(drafts[0].acceptedTotalXof).toBe(8800);
          return reply({ orderNumber: 'DIR-001', status: 'PENDING_PAYMENT_INTEGRATION', fulfillmentMethod: 'PICKUP', currency: 'XOF',
            goodsSubtotalXof: 8500, platformFeeXof: 300, amountBeforeShippingXof: 8800, shippingQuoted: true,
            shippingFeeXof: 0, acceptedTotalXof: 8800, paymentAvailable: false }, 201);
        }
        if (path === '/api/public/direct-orders/payment-status') return reply({ orderNumber: 'DIR-001', currency: 'XOF',
          acceptedTotalXof: 8800, preparationStatus: 'PREPARED', financialStatus: 'PREPARED', paymentAvailable: available,
          availableProviders: available ? ['SASPAY'] : [] });
        if (path === '/api/public/direct-orders/payments') {
          payments.push(req.postDataJSON());
          expect(req.postDataJSON().token).toBe(drafts[0].recoveryToken);
          expect(req.postDataJSON().provider).toBe('SASPAY');
          expect(req.postDataJSON().payerEmail).toBe(emailRequired ? 'cliente@example.com' : undefined);
          return reply({ id: 'payment', status: 'PENDING', currency: 'XOF', expectedAmount: 8800,
            reconciliationRequired: false, checkoutUrl: 'https://checkout.saspay.me/checkout/synthetic' });
        }
        throw new Error('Unexpected direct checkout request ' + path);
      });
      await page.context().route('https://**/*', r => r.abort('blockedbyclient'));
      await page.context().route('https://checkout.saspay.me/**', r => r.fulfill({ contentType: 'text/html', body: '<h1>Paiement simulé</h1>' }));
      await page.goto('/v/' + publicId);
      await page.getByRole('button', { name: 'Ajouter au panier' }).click();
      await page.getByRole('link', { name: 'Voir mon panier' }).click();
      await page.getByRole('link', { name: 'Préparer mes coordonnées' }).click();
      await page.getByLabel('Prénom *').fill('Awa');
      await page.getByLabel('Nom *', { exact: true }).fill('Diop');
      await page.getByLabel('Téléphone *').fill('+221771234567');
      if (available && emailRequired) {
        await expect(page.getByRole('button', { name: 'Vérifier mon récapitulatif' })).toBeDisabled();
        await page.getByLabel('Email (requis pour le paiement)').fill('cliente@example.com');
      }
      await page.getByRole('button', { name: 'Vérifier mon récapitulatif' }).click();
      expect(drafts).toHaveLength(0);
      await noOverflow(page);
      await page.getByRole('checkbox', { name: /J'accepte le total/ }).check();
      await page.screenshot({ path: testInfo.outputPath('direct-checkout-recap-mobile.png'), fullPage: true });
      await page.getByRole('button', { name: available ? 'Confirmer et payer' : 'Confirmer ma commande' }).click();
      if (available) await expect(page).toHaveURL('https://checkout.saspay.me/checkout/synthetic');
      else await expect(page.getByRole('heading', { name: 'Votre commande est enregistrée' })).toBeVisible();
      expect(drafts).toHaveLength(1);
      expect(payments).toHaveLength(available ? 1 : 0);
    });
  }
}
