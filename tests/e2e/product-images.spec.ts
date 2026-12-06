import {test,expect} from '@playwright/test';
test('catalog product images load on desktop and mobile',async({page})=>{
 await page.goto('/blue-team/ai-agent');
 await page.getByRole('textbox',{name:'Message',exact:true}).fill('I want design assets.');
 await page.getByRole('button',{name:'Send message',exact:true}).click();
 const images=page.locator('.sim-product-list img');await expect(images.first()).toBeVisible();
 await expect.poll(()=>images.first().evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
 await page.screenshot({path:'artifacts/product-images-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await expect(images.first()).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:'artifacts/product-images-mobile.png',fullPage:true});
});

test('all category artwork is served locally',async({request})=>{
 for(const category of ['research','templates','design','courses','api','data']){
  const r=await request.get('/products/'+category+'.webp');expect(r.ok()).toBeTruthy();expect(r.headers()['content-type']).toContain('image/webp');expect((await r.body()).length).toBeGreaterThan(1000);
 }
});
