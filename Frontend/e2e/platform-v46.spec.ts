import { expect, Page, test } from '@playwright/test';
import { mockApi, noOverflow, session, shopId } from './api-mock';

async function setup(page:Page, allowed=true) {
  await session(page);await mockApi(page);
  await page.route('**/api/platform/admin/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname;
    if(path.endsWith('/access'))return route.fulfill({json:{allowed,mfaRequired:false}});
    if(!allowed)return route.fulfill({status:403,json:{code:'PLATFORM_ADMIN_FORBIDDEN'}});
    if(path.endsWith('/overview'))return route.fulfill({json:{asOf:'2026-12-02T12:00:00Z',from:'2026-01-01',toExclusive:'2026-12-03',timezone:'Africa/Dakar',organizations:42,activeOrganizations:40,newOrganizations:7,trialing:10,paidActive:25,expired:6,suspended:1,notProvisioned:0,verifiedGrossRevenueXof:240000,cumulativeGrossRevenueXof:1200000,verifiedPayments:24,maturedTrialCohort:30,convertedTrialCohort:18,mrrXof:null,netRevenueXof:null}});
    if(path.endsWith('/analytics'))return route.fulfill({json:{currency:'XOF',months:[{month:'2026-11',verifiedGrossRevenueXof:100000,verifiedPayments:10},{month:'2026-12',verifiedGrossRevenueXof:140000,verifiedPayments:14}]}});
    const row={id:shopId,name:'Boutique sans transaction',status:'ACTIVE',subscriptionStatus:'PAST_DUE',trialEndsAt:'2026-11-30T00:00:00Z',futurePaidPeriods:1};
    if(path.endsWith('/'+shopId))return route.fulfill({json:{organization:row,recentPeriods:[],totalPeriods:0,verifiedGrossRevenueXof:0}});
    return route.fulfill({json:{items:url.searchParams.get('query')==='absente'?[]:[row],total:url.searchParams.get('query')==='absente'?0:1,page:0,size:20,asOf:'2026-12-02T12:00:00Z'}});
  });
}
for(const width of [320,390,768,1440])for(const theme of ['light','dark']) {
  test(`administration V4.6 ${width} ${theme}`,async({page},info)=>{
    await page.setViewportSize({width,height:960});
    await page.addInitScript(value=>localStorage.setItem('groupia.theme',value),theme);
    await setup(page);await page.goto('/administration');
    await expect(page.getByRole('heading',{name:'Vue d’ensemble',exact:true})).toBeVisible();
    await expect(page.getByText('MRR indisponible',{exact:false})).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Administration Groupia'}).getByRole('link')).toHaveCount(5);
    await noOverflow(page);
    await page.screenshot({path:info.outputPath(`platform-${width}-${theme}.png`),fullPage:true});
    await page.getByRole('link',{name:'Boutiques',exact:true}).click();
    await expect(page.getByRole('cell').filter({has:page.locator('strong').filter({hasText:'Boutique sans transaction'})})).toBeVisible();
    await page.getByRole('button',{name:'Consulter Boutique sans transaction'}).click();
    await expect(page.getByRole('region',{name:'Détail de la boutique'})).toBeVisible();
    await page.getByLabel('Rechercher une boutique').fill('absente');await page.getByRole('button',{name:'Appliquer'}).click();
    await expect(page.getByText('Aucune boutique ne correspond à ces filtres.')).toBeVisible();await noOverflow(page);
  });
}
test('une session marchande ne charge aucune donnée globale',async({page})=>{
  await setup(page,false);const requests:string[]=[];
  page.on('request',r=>{if(r.url().includes('/api/platform/admin/'))requests.push(new URL(r.url()).pathname);});
  await page.goto('/administration/boutiques');await expect(page.getByRole('heading',{name:'Accès réservé'})).toBeVisible();
  expect(requests.every(path=>path.endsWith('/access'))).toBe(true);
});
