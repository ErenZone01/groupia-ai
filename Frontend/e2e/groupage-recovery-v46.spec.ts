import { expect, Page, test } from '@playwright/test';
import { group, groupId, mockApi, noOverflow, session, shopId } from './api-mock';
import { CampaignView } from '../src/app/api/generated/models';

async function prepare(page: Page, offers = false) {
  await page.goto('/app/groupages/nouveau');
  await page.getByLabel('Titre', { exact: true }).fill('Création à reprendre');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Tarification de la livraison').selectOption('FIXED');
  await page.getByLabel('Tarif de livraison (F CFA)').fill('2000');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  if (offers) {
    await page.getByLabel('Produit et variante').selectOption({ label: 'Chemise en lin · Standard' });
    await page.getByLabel('Prix dans ce groupage (F CFA)').fill('5500');
    await page.getByRole('button', { name: 'Ajouter au groupage', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
}

for (const lost of ['creation', 'opening'] as const) {
  test(`groupage : réponse ${lost} perdue puis rechargement reprend la même commande`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await session(page);
    const state = await mockApi(page);
    state.groups.length = 0;
    const commands: { key: string; body: unknown }[] = [];
    let current: CampaignView | undefined;
    let openings = 0;
    await page.route(`**/api/organizations/${shopId}/grouping-campaigns`, async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      commands.push({ key: route.request().headers()['idempotency-key'], body: route.request().postDataJSON() });
      if (!current) {
        current = { ...structuredClone(group), ...route.request().postDataJSON(), offers: [], status: 'DRAFT', version: 7 };
        state.groups.push(current!);
        if (lost === 'creation') return route.abort('failed');
      }
      return route.fulfill({ status: 201, json: current });
    });
    await page.route(`**/grouping-campaigns/${groupId}/open`, route => {
      openings++;
      current!.status = 'OPEN'; current!.version = 99;
      return route.abort('failed');
    });
    await prepare(page, lost === 'opening');
    await page.getByRole('button', { name: lost === 'creation' ? 'Enregistrer comme brouillon' : 'Publier le groupage', exact: true }).click();
    const resume = page.getByRole('button', { name: 'Reprendre l’enregistrement' });
    await expect(resume).toBeEnabled();
    await expect(page.locator('.wizard-error')).toBeVisible();
    expect(commands).toHaveLength(1);
    expect(commands[0].key).toMatch(/^[0-9a-f-]{36}$/);
    await page.reload();
    await expect(resume).toBeEnabled();
    await expect(page.getByRole('heading', { name: 'Vérifiez avant de publier' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Étape 1 : Informations' })).toBeDisabled();
    expect(commands).toHaveLength(1); // No automatic write on restoration.
    await noOverflow(page);
    await resume.click();
    await expect(page).toHaveURL(new RegExp(`/app/groupages/${groupId}`));
    expect(commands).toHaveLength(2);
    expect(commands[1]).toEqual(commands[0]);
    expect(state.groups).toHaveLength(1);
    expect(openings).toBe(lost === 'opening' ? 1 : 0);
    expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('groupia.groupage-create:')))).toEqual([]);
  });
}

test('groupage : stockage refusé bloque le POST avant tout effet serveur', async ({ page }) => {
  await session(page);
  const state = await mockApi(page);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith('groupia.groupage-create:')) throw new DOMException('Denied', 'SecurityError');
      return original.call(this, key, value);
    };
  });
  await prepare(page);
  await page.getByRole('button', { name: 'Enregistrer comme brouillon' }).click();
  await expect(page.locator('.wizard-error')).toContainText('Aucun groupage n’a été envoyé');
  expect(state.calls.filter(call => call.method === 'POST' && call.path.endsWith('/grouping-campaigns'))).toEqual([]);
});
