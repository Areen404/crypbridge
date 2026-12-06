import {test,expect} from '@playwright/test';
test('hosted D1 purchase and resource survive refresh',async({page})=>{
 test.setTimeout(60000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/blue-team/ai-agent');
 await page.getByRole('textbox',{name:'Message',exact:true}).fill('Buy the Digital Planner.');
 await page.getByRole('button',{name:'Send message',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Digital Planner',exact:true})).toBeVisible({timeout:20000});
 await page.getByRole('button',{name:'Select product',exact:true}).first().click();
 await page.getByRole('button',{name:'Use USDC',exact:true}).click();
 await page.getByRole('button',{name:'Approve',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Authorized payment completed',exact:true})).toBeVisible({timeout:20000});
 await page.reload();await expect(page.getByRole('heading',{name:'Authorized payment completed',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Open purchased resource',exact:true}).click();
 await expect(page.locator('.sim-delivery')).toContainText('Digital Planner');expect(errors).toEqual([]);
 await page.screenshot({path:'artifacts/cloudflare/d1-delivered-resource.png',fullPage:true});
});
