import { test, expect } from '@playwright/test';
test('Red Team tracks a scam and holds its test deposit after ten seconds',async({page})=>{
 await page.goto('/red-team');
 await page.getByRole('tab',{name:'Non-stop scam',exact:true}).click();
 await page.getByRole('button',{name:'Run scam response',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'Tracking scam funds'})).toBeVisible();
 await expect(page.getByRole('status').filter({hasText:'Simulated custodial hold approved'})).toBeVisible({timeout:20000});
 await page.reload();await page.getByRole('tab',{name:'Non-stop scam',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'Simulated custodial hold approved'})).toBeVisible();
 await page.getByText('Automatically generated evidence and report',{exact:true}).click();
 await expect(page.locator('pre').filter({hasText:'Deterministic evidence compiler'})).toContainText('SCAM_EVIDENCE_SUBMITTED');
});
