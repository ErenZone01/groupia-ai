import { test, expect, Page } from '@playwright/test';
import { mockApi, session, shopId, groupId, noOverflow } from './api-mock';

async function central(page: Page) {
  await session(page);
  await mockApi(page);
  const records = Array.from({ length: 23 }, (_, i) => ({
    id: '90000000-0000-4000-8000-' + String(Math.max(1, i)).padStart(12, '0'),
    type: i % 2 ? 'DIRECT' : 'GROUPING',
    orderNumber: (i % 2 ? 'DIR-' : 'GRP-') + String(i + 1).padStart(12, '0'),
    customerName: i === 22 ? 'Cliente rare' : 'Awa Diop', customerPhone: '+221771234567',
    campaignId: i % 2 ? null : groupId, campaignTitle: i % 2 ? null : 'Sacs et accessoires',
    commercialStatus: i % 2 ? 'PAYMENT_CONFIRMED' : 'CONFIRMED', fulfillmentStatus: 'NOT_READY',
    initialPaymentStatus: i === 0 ? 'REVIEW_REQUIRED' : i === 2 ? null : 'SETTLED',
    shippingPaymentStatus: i === 4 ? 'PENDING' : null,
    amount: 15300, amountScope: i % 2 ? 'TOTAL' : 'INITIAL', goodsSubtotal: 15000,
    currency: 'XOF', placedAt: '2026-11-25T12:00:00Z', itemCount: 1, previewProductIds: [],
  }));
  const calls: URL[] = [];
  await page.route('**/api/organizations/*/commerce/orders**', async route => {
    const url = new URL(route.request().url()); calls.push(url);
    expect(route.request().method()).toBe('GET');
    const query = url.searchParams.get('query')?.toLowerCase() ?? '';
    const type = url.searchParams.get('type');
    const filtered = records.filter(r => (r.orderNumber + ' ' + r.customerName + ' ' + r.campaignTitle).toLowerCase().includes(query));
    const typed = filtered.filter(r => !type || r.type === type);
    const index = Number(url.searchParams.get('page') ?? 0), size = Number(url.searchParams.get('size') ?? 20);
    await route.fulfill({ json: { items: typed.slice(index * size, (index + 1) * size), page: index, size,
      totalElements: typed.length, totalPages: Math.ceil(typed.length / size),
      groupingCount: filtered.filter(r => r.type === 'GROUPING').length,
      directCount: filtered.filter(r => r.type === 'DIRECT').length, asOf: '2026-12-01T12:00:00Z' } });
  });
  return { calls, records };
}

for (const [width, theme] of [[360, 'light'], [390, 'dark'], [1440, 'light'], [1440, 'dark']] as const) {
  test(`commandes centrales V4.6 ${width} ${theme}`, async ({ page }, info) => {
    const state = await central(page);
    await page.setViewportSize({ width, height: 920 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/app/orders');
    await expect(page.getByRole('heading', { name: 'Commandes', exact: true })).toBeVisible();
    await expect(page.locator('.central-order')).toHaveCount(20);
    await expect(page.getByRole('button', { name: /^Vente directe/ })).toContainText('11');
    await expect(page.getByRole('button', { name: /^Groupages/ })).toContainText('12');
    await expect(page.getByText('Paiement à vérifier', { exact: true })).toBeVisible();
    await expect(page.getByText('Paiement non renseigné', { exact: true })).toBeVisible();
    await expect(page.getByText('Transport à régler', { exact: true })).toBeVisible();
    await noOverflow(page);
    expect(state.calls).toHaveLength(1);
    await page.screenshot({ path: info.outputPath(`central-orders-${width}-${theme}.png`), fullPage: true });
    await page.getByRole('searchbox', { name: 'Rechercher une commande' }).fill('Cliente rare');
    await expect(page.locator('.central-order')).toHaveCount(1);
    await expect(page.getByText('Cliente rare', { exact: true })).toBeVisible();
    expect(state.calls.at(-1)?.searchParams.get('query')).toBe('Cliente rare');
    await expect(page).toHaveURL(/q=Cliente/);
  });
}

test('pagination globale, identité type + ID et retour au filtre du détail', async ({ page }) => {
  const state = await central(page);
  await page.route('**/api/organizations/*/orders/*', route => route.fulfill({ json: {
    id: state.records[22].id, organizationId: shopId, campaignId: groupId,
    customerContactSnapshot: { firstName: 'Cliente', lastName: 'rare', phoneE164: '+221771234567' },
    order: { orderNumber: state.records[22].orderNumber, status: 'CONFIRMED', fulfillmentStatus: 'NOT_READY',
      currency: 'XOF', initialAmountDue: 15300, goodsSubtotal: 15000, platformFeeAmount: 300, items: [] },
  } }));
  await page.goto('/app/orders');
  await expect(page.getByRole('link', { name: 'Voir la commande GRP-000000000001', exact: true })).toHaveAttribute('href', /\/app\/orders\/90000000/);
  await expect(page.getByRole('link', { name: 'Voir la commande DIR-000000000002', exact: true })).toHaveAttribute('href', /\/app\/vente-directe\/commandes\/90000000/);
  await page.getByRole('button', { name: 'Suivante', exact: true }).click();
  await expect(page.locator('.central-order')).toHaveCount(3);
  await page.getByRole('link', { name: 'Voir la commande GRP-000000000023', exact: true }).click();
  await page.getByRole('link', { name: /Toutes les commandes/ }).click();
  await expect(page).toHaveURL(/page=1/);
  await expect(page.locator('.central-order')).toHaveCount(3);
  await page.getByRole('button', { name: /^Vente directe/ }).click();
  await expect(page.locator('.central-order')).toHaveCount(11);
  expect(state.calls.at(-1)?.searchParams.get('page')).toBe('0');
  expect(state.calls.at(-1)?.searchParams.get('type')).toBe('DIRECT');
});

test('une réponse de recherche dépassée ne remplace pas les nouveaux résultats', async ({ page }) => {
  await central(page);
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/commerce/orders**', async route => {
    if (!new URL(route.request().url()).searchParams.get('query')) return route.fallback();
    if (new URL(route.request().url()).searchParams.get('query') === 'ancien') {
      await waiting;
      await route.fulfill({ json: { items: [{ id: 'old', type: 'DIRECT', customerName: 'Réponse dépassée' }], totalElements: 1 } }).catch(() => undefined);
    } else await route.fallback();
  });
  await page.goto('/app/orders');
  const search = page.getByRole('searchbox', { name: 'Rechercher une commande' });
  await search.fill('ancien');
  await page.waitForRequest(request => request.url().includes('query=ancien'));
  await search.fill('Cliente rare');
  await expect(page.getByText('Cliente rare', { exact: true })).toBeVisible();
  release();
  await expect(page.getByText('Réponse dépassée')).toHaveCount(0);
});

test('détail direct accessible en un clic, reprise du filtre et incident bloquant la remise', async ({page}) => {
  const {records}=await central(page);
  const order=records[1];
  const requests:string[]=[];
  await page.route('**/api/organizations/*/direct-orders**', route => {
    const path=new URL(route.request().url()).pathname; requests.push(path);
    if(path.endsWith('/payment-status')) return route.fulfill({json:{orderNumber:order.orderNumber,financialStatus:'REVIEW_REQUIRED',fulfillmentAllowed:false}});
    if(path.endsWith('/'+order.id)) return route.fulfill({json:{version:3,
      order:{id:order.id,orderNumber:order.orderNumber,status:'READY_FOR_PICKUP',fulfillmentMethod:'PICKUP',currency:'XOF',goodsSubtotalXof:15000,platformFeeXof:300,acceptedTotalXof:15300,amountBeforeShippingXof:15300,itemCount:1},
      contact:{firstName:'Awa',lastName:'Diop',phoneE164:'+221771234567'},items:[],deliveryAddress:null,platformFeeRule:{amount:'300'},
    }});
    return route.fulfill({status:404,json:{}});
  });
  await page.goto('/app/orders?type=DIRECT');
  await page.getByRole('link',{name:'Voir la commande '+order.orderNumber,exact:true}).click();
  await expect(page.getByRole('heading',{name:'Commande directe',exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'Détail de la commande'})).toContainText('Awa Diop');
  await expect(page.getByRole('button',{name:'Confirmer le retrait par la cliente'})).toHaveCount(0);
  expect(requests).toHaveLength(2);
  expect(requests.some(path=>path.endsWith('/direct-orders'))).toBe(false);
  await page.getByRole('link',{name:'Toutes les commandes',exact:false}).click();
  await expect(page).toHaveURL(/type=DIRECT/);
  await expect(page.locator('.central-order')).toHaveCount(11);
});

test('commandes centrales : textes longs, clavier et zoom 200 % à 320px', async ({page}) => {
  const {records}=await central(page);
  records[0].customerName='ClienteSansEspaces'.repeat(10);
  records[0].amount=Number.MAX_SAFE_INTEGER;
  await page.setViewportSize({width:320,height:900});
  await page.goto('/app/orders');
  await expect(page.locator('.central-order')).toHaveCount(20);
  await page.evaluate(()=>document.documentElement.style.fontSize='28px');
  await noOverflow(page);
  await page.getByRole('button',{name:/^Vente directe/}).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button',{name:/^Vente directe/})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.central-order')).toHaveCount(11);
  await noOverflow(page);
});
