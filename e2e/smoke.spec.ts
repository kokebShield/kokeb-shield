import { expect, test } from '@playwright/test';

test('web entry loads with neutral Kokeb disguise title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Kokeb (ኮከብ)');
  await expect(page.getByRole('heading', { name: 'Kokeb (ኮከብ)' })).toBeVisible();
});
