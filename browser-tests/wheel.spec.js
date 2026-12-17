import { test, expect } from '@playwright/test';

test('wheel stack: moon jar gives two stacks and fits a phone', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/wheel.html');
  await expect(page.locator('#form-select')).toHaveValue('moonjar');
  await expect(page.locator('.stack h3')).toHaveCount(2);
  await expect(page.locator('.stack h3').nth(1)).toContainText('Upper bowl');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.selectOption('#form-select', 'mug');
  await expect(page.locator('.stack h3')).toHaveCount(1);
  await page.locator('#calibrate summary').click();
  const measured = page.locator('#band-rows input[data-f="measured"]');
  const n = await measured.count();
  for (let i = 0; i < n; i++) await measured.nth(i).fill(String(i + 2));
  await expect(page.locator('#totals')).toContainText('Corrected from your test pot');
  expect(errors).toEqual([]);
});
