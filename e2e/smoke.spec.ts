import { expect, test } from '@playwright/test';

test('web entry loads with neutral Cycle Care disguise title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Cycle Care');
  await expect(page.getByRole('heading', { name: 'Cycle Care' })).toBeVisible();
});
