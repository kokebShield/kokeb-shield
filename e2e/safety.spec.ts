import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('protected route is reachable without changing the visible URL', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Protected passcode (4–6 digits)').fill('2580');
  await page.getByLabel('Confirm protected passcode').fill('2580');
  await page.getByLabel('Diary passcode (4–6 digits)').fill('7391');
  await page.getByLabel('Confirm diary passcode').fill('7391');
  await page.getByRole('button', { name: 'Save and open calendar' }).click();

  await expect(page.getByRole('button', { name: 'Day 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await page.getByRole('button', { name: 'Day 5', exact: true }).click();
  await page.getByRole('button', { name: 'Day 8', exact: true }).click();
  await page.getByRole('button', { name: 'Day 10', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Has 72 hours passed?' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.getByRole('button', { name: 'Exit' })).toBeVisible();
});

test('organization entity button at top-left opens portal on the same URL', async ({ page }) => {
  await page.goto('/');
  const orgBtn = page.getByRole('button', { name: 'I am an organization entity' });
  await expect(orgBtn).toBeVisible();
  await orgBtn.click();
  await expect(
    page.getByRole('heading', { name: 'Institution Portal (SYNTHETIC DEMO)' }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  await page.getByRole('button', { name: /Back to Cycle Care/i }).click();
  await expect(page.getByRole('heading', { name: 'Cycle Care' })).toBeVisible();
});

test('disguise and protected shell have no serious axe findings', async ({ page }) => {
  await page.goto('/');
  const entryResults = await new AxeBuilder({ page }).analyze();
  expect(
    entryResults.violations.filter((violation) =>
      ['critical', 'serious'].includes(violation.impact ?? ''),
    ),
  ).toEqual([]);
});
