import { test, expect } from '@playwright/test';

test('research purchase reaches approval and persisted mock wallet survives reload', async ({ page }) => {
  await page.goto('/blue-team/ai-agent');
  await expect(page.locator('.cb-wallet')).toContainText('50.00 USDC');
  const before = await (await page.request.get('/api/lab/status')).json();
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Buy me a research report about AI security for 1 USDC.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await page.getByRole('button', { name: 'Select product', exact: true }).first().click();
  await page.getByRole('button', { name: 'Use USDC', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  const after = await (await page.request.get('/api/lab/status')).json();
  expect(after.environmentId).toBe(before.environmentId);
  expect(after.wallets.buyer).toBe(before.wallets.buyer);
  expect(after.publicNetworkSubmission).toBe(false);
  await expect(page.locator('.cb-wallet')).toContainText('50.00 USDC');
});

for (const fault of [
  { name: 'empty gateway', status: 502, contentType: 'text/plain', body: '', error: 'empty response' },
  { name: 'HTML fallback', status: 200, contentType: 'text/html', body: '<html>Frontend</html>', error: 'expected JSON, received text/html' },
  { name: 'no content', status: 204, contentType: 'application/json', body: '', error: 'empty response' },
  { name: 'truncated JSON', status: 200, contentType: 'application/json', body: '{', error: 'invalid JSON response' },
  { name: 'server failure', status: 500, contentType: 'application/json', body: '{"code":"INTERNAL_ERROR","error":"Operation failed. No success has been recorded."}', error: 'INTERNAL_ERROR: Operation failed' },
]) test(`purchase shows useful error for ${fault.name}`, async ({ page }) => {
  await page.goto('/blue-team/ai-agent');
  const input = page.getByRole('textbox', { name: 'Message', exact: true });
  await expect(input).toBeEnabled();
  await page.route('**/api/lab/conversations', route => route.fulfill(fault));
  await input.fill('Buy me a research report about AI security for 1 USDC.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(`/api/lab/conversations (HTTP ${fault.status})`);
  await expect(page.getByRole('alert')).toContainText(fault.error);
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
});

test('session outage explains simulation wallet unavailability', async ({ page }) => {
  await page.route('**/api/session', route => route.fulfill({status:502, contentType:'application/json', body:JSON.stringify({code:'API_UNAVAILABLE',error:'Cannot reach the API server.'})}));
  await page.goto('/blue-team/ai-agent');
  await expect(page.getByRole('alert')).toContainText('/api/session (HTTP 502): API_UNAVAILABLE');
  await expect(page.locator('.cb-wallet')).toContainText('Wallet unavailable');
  await expect(page.locator('.cb-wallet')).not.toContainText('Wallet not connected');
});
