import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('receive a delivery, print tags and see it saved to SAP @phone', async ({ page }) => {
  await page.getByRole('link', { name: /Northgate Steel Supply/ }).click();
  await expect(page.getByRole('heading', { name: /PO 20418/ })).toBeVisible();
  await page.getByRole('button', { name: 'Everything arrived' }).click();
  await page.getByRole('button', { name: /Receive and print tags/ }).click();

  await expect(page).toHaveURL(/\/tags\?lots=/);
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByText('QC hold: do not use until inspected').first()).toBeVisible();

  await page.goto('/sync');
  await expect(page.locator('.job').first()).toContainText('Goods receipt for PO 20418, 2 lots');
  await expect(page.locator('.job').first()).toContainText(/Saved/, { timeout: 5000 });
});

test('blocks receiving more than is open', async ({ page }) => {
  await page.goto('/receive?po=421');
  const qty = page.getByLabel('Received (ea)').nth(1);
  await qty.fill('20');
  await page.getByRole('button', { name: /Receive and print tags/ }).click();
  await expect(page.getByRole('alert')).toContainText('20 is more than the 16 still open');
  await expect(page).toHaveURL(/\/receive/);
});

test('inspect a lot: an out-of-tolerance reading blocks the pass, a good one releases it', async ({ page }) => {
  await page.getByRole('link', { name: /Hydraulic hose assembly/ }).click();
  const length = page.getByRole('spinbutton');
  await length.fill('37');
  await expect(page.getByText('Out of tolerance')).toBeVisible();
  for (const group of await page.getByRole('radiogroup').all()) await group.getByRole('radio', { name: /Yes/ }).click();
  await expect(page.getByRole('button', { name: /Pass and release/ })).toBeDisabled();

  await length.fill('36.1');
  await expect(page.getByText('In tolerance')).toBeVisible();
  await page.getByRole('button', { name: /Pass and release/ }).click();

  await page.goto('/lots?status=released');
  await expect(page.getByRole('row', { name: /Hydraulic hose assembly/ })).toBeVisible();
});

test('jobs wait while SAP is unreachable and go through when it is back', async ({ page }) => {
  await page.goto('/sync');
  await page.getByRole('switch', { name: /SAP connection/ }).first().click();
  // Navigate inside the app: the connection switch is part of the demo, not saved across reloads.
  await page.getByRole('link', { name: 'Receive', exact: true }).click();
  await page.getByRole('button', { name: /CoatPro Finishing Supply/ }).click();
  await page.getByRole('button', { name: 'Everything arrived' }).click();
  await page.getByRole('button', { name: /Receive and print tags/ }).click();

  await page.getByRole('link', { name: /SAP sync/ }).first().click();
  const job = page.locator('.job').first();
  await expect(job).toContainText('Could not reach the SAP Business One Service Layer');
  await expect(job).toContainText('Stopped', { timeout: 8000 });

  await page.getByRole('switch', { name: /SAP connection/ }).first().click();
  await expect(job).toContainText('Saved', { timeout: 5000 });
});

test('trace a lot from the list to its history', async ({ page }) => {
  await page.goto('/lots');
  await page.getByLabel('Lot, item, vendor or PO').fill('6205');
  await expect(page.getByRole('row')).toHaveCount(2);
  await page.getByRole('row').nth(1).getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(page.getByText(/Put on hold: two seals torn/)).toBeVisible();
});

for (const path of ['/', '/receive?po=418', '/inspect', '/lots', '/sync']) {
  test(`no accessibility violations on ${path} @phone`, async ({ page }) => {
    await page.goto(path);
    await page.waitForSelector('h1');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}
