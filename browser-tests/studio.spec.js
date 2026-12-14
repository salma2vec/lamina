import {test, expect} from '@playwright/test';
import {createNotebook} from '../src/studio/notebook.js';

test('keyboard measurement entry autosaves and shows sequential shrinkage', async ({page}) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/studio.html');
  await expect(page.getByRole('heading', {name: 'Diagenesis', exact: true})).toBeVisible();
  await page.getByLabel('Wet length (mm)', {exact: true}).fill('100');
  await page.keyboard.press('Tab'); await page.keyboard.type('90');
  await page.keyboard.press('Tab'); await page.keyboard.type('81');
  await expect(page.locator('#measurement-readout')).toContainText('19.00%');
  await expect(page.locator('#progress-summary')).toContainText('1 of 6 bars have all three lengths');
  await page.reload();
  await expect(page.getByLabel('Fired length (mm)', {exact: true})).toHaveValue('81');
  await expect(page.locator('#measurement-readout')).toContainText('19.00%');
  expect(errors).toEqual([]);
});

test('thirty-sample matrix saves controls and preserves separate sample IDs', async ({page}) => {
  await page.goto('/studio.html');
  await page.getByRole('button', {name: '2 / Study surfaces'}).click();
  await page.getByLabel('Keep the same', {exact: true}).fill('Same clay batch and thickness');
  await page.getByRole('button', {name: 'Edit DGN-BURN-02', exact: true}).click();
  await page.getByLabel('Observed surface / sheen', {exact: true}).fill('Satin edge; centre remains matte');
  await page.getByRole('button', {name: 'Edit DGN-BURN-01', exact: true}).click();
  await expect(page.getByLabel('Observed surface / sheen', {exact: true})).toHaveValue('');
  await page.getByRole('button', {name: 'Edit DGN-BURN-02', exact: true}).click();
  await expect(page.getByLabel('Observed surface / sheen', {exact: true})).toHaveValue('Satin edge; centre remains matte');
  await page.getByLabel('Study group', {exact: true}).selectOption('REDH');
  await expect(page.locator('#sample-list tbody tr')).toHaveCount(4);
  await expect(page.getByRole('button', {name: 'Edit DGN-REDH-04', exact: true})).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lamina.studio.v1')));
  expect(saved.samples).toHaveLength(30);
  expect(saved.groupPlans.find(g => g.id === 'BURN').constants).toBe('Same clay batch and thickness');
});

test('component firing fields distinguish 06 and 6 without converting a plan to an observation', async ({page}) => {
  await page.goto('/studio.html');
  await page.getByRole('button', {name: '3 / Record firings'}).click();
  await page.getByLabel('Component', {exact: true}).selectOption('B-body');
  await page.getByLabel('Planned cone', {exact: true}).first().selectOption('06');
  await expect(page.getByLabel('Measured peak (°C)', {exact: true}).first()).toHaveValue('');
  await page.getByLabel('Component', {exact: true}).selectOption('B-insert');
  await expect(page.getByLabel('Planned cone', {exact: true}).first()).toHaveValue('');
  await page.getByLabel('Planned cone', {exact: true}).first().selectOption('6');
  await page.getByRole('button', {name: 'Add a firing stage to this component'}).click();
  await expect(page.locator('.stage-card')).toHaveCount(3);
  await page.getByLabel('Component', {exact: true}).selectOption('B-body');
  await expect(page.locator('.stage-card')).toHaveCount(2);
  await expect(page.getByLabel('Planned cone', {exact: true}).first()).toHaveValue('06');
  await expect(page.locator('#progress-summary')).toContainText('0 firing stages have observations');
});

test('invalid import is atomic and valid import escapes text in print cards', async ({page}) => {
  await page.goto('/studio.html'); await page.getByLabel('Study name', {exact: true}).fill('My original');
  await page.locator('#import-file').setInputFiles({name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"lamina-studio"}')});
  await expect(page.locator('#save-status')).toContainText('kept the existing notebook unchanged');
  await expect(page.getByLabel('Study name', {exact: true})).toHaveValue('My original');
  const n = createNotebook(); n.title = 'Imported study'; n.samples[0].observations = '<img src=x onerror=alert(1)> test';
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#import-file').setInputFiles({name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(n))});
  await expect(page.getByLabel('Study name', {exact: true})).toHaveValue('Imported study');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('#bench-cards .bench-card')).toHaveCount(30);
  expect(await page.locator('#bench-cards img').count()).toBe(0);
  await expect(page.locator('#bench-cards')).toContainText('<img src=x onerror=alert(1)> test');
  await page.emulateMedia({media: 'print'});
  await expect(page.locator('#bench-cards')).toBeVisible();
  await expect(page.locator('.site-header')).toBeHidden();
});

test('export downloads actual measurements and corrupt autosave remains recoverable', async ({page}) => {
  await page.goto('/studio.html'); await page.getByLabel('Wet length (mm)', {exact: true}).fill('100');
  const download = page.waitForEvent('download'); await page.getByRole('button', {name: 'Export notebook', exact: true}).click();
  const file = await download; const stream = await file.createReadStream(); const chunks = [];
  for await (const part of stream) chunks.push(part);
  expect(JSON.parse(Buffer.concat(chunks).toString()).samples[0].wetMM).toBe(100);
  await page.evaluate(() => localStorage.setItem('lamina.studio.v1', '{broken'));
  await page.reload(); await expect(page.locator('#recovery')).toBeVisible();
  await expect(page.locator('#workspace')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('lamina.studio.v1'))).toBe('{broken');
});

test('invalid readings cannot silently become zero or disappear on navigation', async ({page}) => {
  await page.goto('/studio.html'); await page.getByLabel('Wet length (mm)', {exact: true}).fill('-1');
  await expect(page.getByLabel('Wet length (mm)', {exact: true})).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', {name: '2 / Study surfaces'}).click();
  await expect(page.locator('#step-bars')).toBeVisible();
  await page.getByLabel('Wet length (mm)', {exact: true}).fill('100');
  await page.getByRole('button', {name: '2 / Study surfaces'}).click();
  await expect(page.locator('#step-matrix')).toBeVisible();
});

test('cane handoff carries design intent into a new studio tab with no invented measurements', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('lamina.welcomed', '1'));
  await page.goto('/'); await page.locator('[data-panel="build"]').click();
  const popup = page.waitForEvent('popup'); await page.getByRole('button', {name: 'Send this cane to Studio'}).click();
  const studio = await popup; await studio.waitForLoadState();
  await expect(studio.locator('#incoming-design')).toBeVisible();
  await studio.getByRole('button', {name: 'Use this design snapshot'}).click();
  await expect(studio.locator('#design-summary')).toContainText('Cane snapshot');
  await expect(studio.getByLabel('Wet length (mm)', {exact: true})).toHaveValue('');
  expect(await studio.evaluate(() => window.opener === null)).toBe(true);
  await expect(page.locator('#studio-design')).toBeVisible();
});

test('mobile notebook retains a bounded layout and labelled native controls', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844}); await page.goto('/studio.html');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByLabel('Clay / variant name', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: '4 / Fit separate parts'}).click();
  await page.getByLabel('Measured fired opening diameter (mm)', {exact: true}).fill('40');
  await page.getByLabel('Measured fired insert diameter (mm)', {exact: true}).fill('41');
  await expect(page.locator('#fit-result')).toContainText('negative value is interference');
  await expect(page.locator('figcaption')).toHaveText('Diagenesis / visual reference supplied by Salma');
});

test('two open studio tabs surface a saved-version conflict before overwriting', async ({page, context}) => {
  await page.goto('/studio.html');
  const other = await context.newPage(); await other.goto('/studio.html');
  await page.getByLabel('Study name', {exact: true}).fill('First tab');
  await expect(other.locator('#save-conflict')).toBeVisible();
  await other.getByLabel('Study name', {exact: true}).fill('Second tab');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lamina.studio.v1')).title)).toBe('First tab');
  await other.getByRole('button', {name: 'Save this tab instead'}).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lamina.studio.v1')).title)).toBe('Second tab');
  await expect(page.locator('#save-conflict')).toBeVisible();
});

test('retain a real browser overview with the supplied reference and empty measurements', async ({page}, testInfo) => {
  await page.setViewportSize({width: 1440, height: 1050}); await page.goto('/studio.html');
  await expect(page.locator('#bar-list tbody tr')).toHaveCount(6);
  expect(await page.locator('figure img').evaluate(image => image.complete && image.naturalWidth === 1448)).toBe(true);
  const path = testInfo.outputPath('studio-overview.png');
  await page.screenshot({path});
  await testInfo.attach('Studio overview', {path, contentType: 'image/png'});
});
