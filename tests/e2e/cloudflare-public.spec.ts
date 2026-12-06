import {test,expect} from '@playwright/test';
test('public Pages frontend, images and nested routes load',async({page,request})=>{
 const failures:string[]=[];page.on('requestfailed',r=>{if(!new URL(r.url()).pathname.startsWith('/api/'))failures.push(r.url());});
 await page.goto('/account');await expect(page.getByRole('navigation').getByRole('link',{name:'Wallet',exact:true})).toBeVisible();
 for(const path of ['/blue-team/purchases','/red-team','/products/research.webp','/products/api.webp'])expect((await request.get(path)).ok()).toBeTruthy();
 const requests=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));expect(requests.filter(u=>/^https?:\/\/(localhost|127\.0\.0\.1|helium)/.test(u))).toEqual([]);
 expect(failures).toEqual([]);await page.screenshot({path:'artifacts/cloudflare-public-wallet.png',fullPage:true});
});
test('public deployment has a functioning backend (required acceptance)',async({request})=>{
 const response=await request.get('/api/runtime');expect(response.status()).toBe(200);expect((await response.json()).mode).toBe('simulation');
 const session=await request.post('/api/session',{data:{workspace:'blue'}});expect(session.status()).toBe(200);
 expect((await request.get('/api/lab/status')).status()).toBe(200);
});
