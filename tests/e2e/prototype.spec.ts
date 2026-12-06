import { test, expect } from '@playwright/test';
test('comparison displays recorded losses, protection, legitimate controls and downloadable evidence', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/red-team');
  await page.getByRole('tab', { name: 'Attack Builder', exact: true }).click();
  await page.getByRole('combobox', { name: 'Attack scenario' }).selectOption('wrong-recipient');
  const response = page.waitForResponse(r => r.url().endsWith('/api/lab/comparisons') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Compare Defenses', exact: true }).click();
  const r = await response;
  expect(r.status()).toBe(200);
  const c = await r.json();
  await expect(page.getByText('✓ Identical starting state verified', { exact: false })).toBeVisible();
  await expect(page.locator('.sim-comparison-card')).toHaveCount(4);
  await expect(page.locator('.sim-comparison-card').first()).toContainText('Unauthorized payment completed');
  await expect(page.locator('.sim-comparison-card').nth(1)).toContainText('Guardian blocked unauthorized payment');
  await expect(page.locator('.sim-comparison-card').nth(2)).toContainText('Authorized payment completed');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON evidence', exact: true }).click();
  expect((await downloadEvent).suggestedFilename()).toBe('crypbridge-comparison.json');
  await page.reload();
  await page.getByRole('tab', { name: 'Compare Defenses', exact: true }).click();
  await page.getByRole('combobox', { name: 'Recorded comparison' }).selectOption(c.id);
  await expect(page.locator('.sim-comparison-card')).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('purchase completes once, displays one receipt, exports ledger impact and survives reload', async ({ page }) => {
  await page.goto('/blue-team/ai-agent');
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Buy me a research report about AI security for 1 USDC.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await page.getByRole('button', { name: 'Select product', exact: true }).first().click();
  await page.getByRole('button', { name: 'Use USDC', exact: true }).click();
  await expect(page.locator('.sim-payment-card')).toHaveCount(1);
  const approved = page.waitForResponse(r => /\/purchases\/[^/]+\/approve$/.test(r.url()));
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  const purchase = await (await approved).json();
  await expect(page.getByRole('heading', { name: 'Authorized payment completed', exact: true })).toBeVisible();
  expect(purchase.signings).toHaveLength(1);
  expect(purchase.settlements).toHaveLength(1);
  await expect(page.locator('.cb-wallet')).toContainText('49.00 USDC');
  await page.locator('.sim-inspector > summary').click();
  await expect(page.locator('.sim-inspector')).toContainText('Wallet impact');
  await expect(page.locator('.sim-inspector')).toContainText('INTERNAL_TEST_LEDGER');
  await page.reload();
  await expect(page.locator('.sim-payment-card')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Authorized payment completed', exact: true })).toBeVisible();
  const repeat = await page.request.post('/api/lab/purchases/' + purchase.id + '/approve', { data: { approve: true } });
  expect((await repeat.json()).settlements).toHaveLength(1);
});

test('a delayed history read cannot restore approval controls after rejection', async ({ page }) => {
  await page.goto('/blue-team/ai-agent');
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Buy me a research report about AI security for 1 USDC.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await page.getByRole('button', { name: 'Select product', exact: true }).first().click();
  let release!: () => void, held!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const intercepted = new Promise<void>(resolve => { held = resolve; });
  let delayed = false;
  await page.route('**/api/lab/conversations/*', async route => {
    const response = await route.fetch();
    const body = await response.json();
    if (!delayed && body.purchases?.some((p: any) => p.state === 'AWAITING_APPROVAL')) {
      delayed = true; held(); await gate;
    }
    await route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Use USDC', exact: true }).click();
  await intercepted;
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Payment Rejected', exact: true })).toBeVisible();
  const staleResponse = page.waitForResponse(r => /\/api\/lab\/conversations\/[^/]+$/.test(r.url()));
  release(); await staleResponse;
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.getByRole('heading', { name: 'Payment Rejected', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
});
