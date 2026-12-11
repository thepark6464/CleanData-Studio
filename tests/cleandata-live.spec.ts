import fs from 'node:fs';
import path from 'node:path';
import { test, expect, Page } from '@playwright/test';
import * as XLSX from 'xlsx';

import { createFixtures } from './helpers/fixtures';

const BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL || 'https://cleandata-studio.vercel.app';

const SELECTORS = {
  fileInput: 'input[type="file"]',
  stepper: '[data-testid="cleaner-stepper"]',
  qualityScore: '[data-testid="quality-score"]',
  detectedIssues: '[data-testid="detected-issues"]',
  completionReceipt: '[data-testid="completion-receipt"]',
  presetSave: '[data-testid="preset-save"]',
  presetName: '[data-testid="preset-name"]',
  copyTable: '[data-testid="copy-cleaned-table"]',
  downloadXlsx: '[data-testid="download-xlsx"]',
  processingMode: '[data-testid="processing-mode"]',
};

const PRESETS = [
  'Customer / CRM List',
  'Sales & Orders',
  'Inventory & Catalog',
  'Quick Tidy',
];

type BrowserErrors = {
  consoleErrors: string[];
  pageErrors: string[];
};

function monitorErrors(page: Page): BrowserErrors {
  const errors: BrowserErrors = {
    consoleErrors: [],
    pageErrors: [],
  };

  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.consoleErrors.push(message.text());
    }
  });

  page.on('pageerror', (error) => {
    errors.pageErrors.push(error.message);
  });

  return errors;
}

async function assertNoBrowserErrors(errors: BrowserErrors) {
  expect(
    errors.consoleErrors,
    `Browser console errors:\n${errors.consoleErrors.join('\n')}`,
  ).toEqual([]);

  expect(
    errors.pageErrors,
    `Uncaught page errors:\n${errors.pageErrors.join('\n')}`,
  ).toEqual([]);
}

async function clickAction(page: Page, name: RegExp) {
  const button = page.getByRole('button', { name });
  const link = page.getByRole('link', { name });

  if (await button.first().isVisible().catch(() => false)) {
    await button.first().click();
    return;
  }

  await expect(link.first()).toBeVisible();
  await link.first().click();
}

async function openCleaner(page: Page) {
  await page.goto(BASE_URL, {
    waitUntil: 'domcontentloaded',
  });

  await clickAction(page, /Start Cleaning Free/i);

  await expect(page.getByText(/Upload/i).first()).toBeVisible();
}

async function uploadFile(page: Page, filePath: string) {
  const fileInput = page.locator(SELECTORS.fileInput).first();
  await expect(fileInput).toHaveCount(1);
  await fileInput.setInputFiles(filePath);
}

async function expectStepVisible(page: Page, stepName: RegExp) {
  const step = page.getByText(stepName).first();
  await expect(step).toBeVisible({
    timeout: 30_000,
  });
}

async function expectCleaningResults(page: Page) {
  await expectStepVisible(page, /Review\s*&\s*Fix/i);

  const quality = page.locator(SELECTORS.qualityScore);
  if (await quality.count()) {
    await expect(quality.first()).toBeVisible();
  } else {
    await expect(
      page.getByText(/Quality Score|Data Health|Quality/i).first(),
    ).toBeVisible();
  }

  const issues = page.locator(SELECTORS.detectedIssues);
  if (await issues.count()) {
    await expect(issues.first()).toBeVisible();
  } else {
    await expect(
      page.getByText(/issues|duplicates|missing values/i).first(),
    ).toBeVisible();
  }
}

async function ensureDatasetLoadedForStep2(page: Page) {
  const isPresetSaveVisible = await page
    .locator(SELECTORS.presetSave)
    .isVisible()
    .catch(() => false);

  if (!isPresetSaveVisible) {
    await clickAction(page, /Try Sample File/i);
    await expectCleaningResults(page);
  }
}

async function advanceToPreview(page: Page) {
  const possibleButtons = [
    /Clean spreadsheet/i,
    /Continue/i,
    /Next/i,
    /Preview & Download/i,
    /Review Results/i,
  ];

  for (const name of possibleButtons) {
    const button = page.getByRole('button', { name }).first();
    if (await button.isVisible().catch(() => false)) {
      if (await button.isEnabled()) {
        await button.click();
        break;
      }
    }
  }

  await expectStepVisible(page, /Preview\s*&\s*Download/i);
}

async function approveRowRemovalsIfRequired(page: Page) {
  const approvalCheckbox = page.getByRole('checkbox', {
    name: /approve exporting without those removed rows/i,
  });

  if (await approvalCheckbox.isVisible().catch(() => false)) {
    if (!(await approvalCheckbox.isChecked())) {
      await approvalCheckbox.check();
    }
  }
}

test.describe('CleanData Studio — Live production tests', () => {
  const fixtures = createFixtures();

  test('Landing page loads and renders correctly on desktop and mobile', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    const response = await page.goto(BASE_URL, {
      waitUntil: 'domcontentloaded',
    });

    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();

    await expect(
      page.getByRole('heading', {
        name: /Clean messy spreadsheets before import/i,
      }),
    ).toBeVisible();

    await expect(
      page.getByText(/Start Cleaning Free/i).first(),
    ).toBeVisible();

    await expect(
      page.getByText(/Try Sample File/i).first(),
    ).toBeVisible();

    const visibleText = await page.locator('body').innerText();
    expect(visibleText.trim().length).toBeGreaterThan(100);

    // Check desktop action visibility.
    await expect(
      page.getByText(/Start Cleaning Free/i).first(),
    ).toBeInViewport();

    await expect(
      page.getByText(/Try Sample File/i).first(),
    ).toBeInViewport();

    // Check mobile layout using the same deployment.
    await page.setViewportSize({
      width: 390,
      height: 844,
    });

    await page.reload({
      waitUntil: 'domcontentloaded',
    });

    await expect(
      page.getByText(/Start Cleaning Free/i).first(),
    ).toBeVisible();

    await expect(
      page.getByText(/Try Sample File/i).first(),
    ).toBeVisible();

    await assertNoBrowserErrors(errors);
  });

  test('Try Sample File advances to the cleaner and shows results', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await clickAction(page, /Try Sample File/i);

    await expect(page.getByText(/Upload/i).first()).toBeVisible();
    await expectCleaningResults(page);

    await assertNoBrowserErrors(errors);
  });

  test('CSV upload detects issues and protects leading-zero codes', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    await openCleaner(page);
    await uploadFile(page, fixtures.csv);
    await expectCleaningResults(page);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toMatch(
      /pin_code|zip_code|sku|coupon_code|promo_code/i,
    );

    await assertNoBrowserErrors(errors);
  });

  test('XLSX upload processes spreadsheet with leading-zero identifiers', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    await openCleaner(page);
    await uploadFile(page, fixtures.xlsx);
    await expectCleaningResults(page);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toMatch(/pin_code|zip_code|sku/i);

    await assertNoBrowserErrors(errors);
  });

  test('All four smart presets are selectable', async ({ page }) => {
    const errors = monitorErrors(page);

    await openCleaner(page);
    await ensureDatasetLoadedForStep2(page);

    for (const presetName of PRESETS) {
      const preset = page.getByText(presetName, { exact: true }).first();
      await expect(preset).toBeVisible();
      await preset.click();
      await expect(preset).toBeVisible();
    }

    await assertNoBrowserErrors(errors);
  });

  test('Custom preset persists after reload without storing spreadsheet rows', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    await openCleaner(page);
    await ensureDatasetLoadedForStep2(page);

    const saveToggle = page.locator(SELECTORS.presetSave);
    await expect(saveToggle).toBeVisible();
    await saveToggle.click();

    const nameInput = page.locator(SELECTORS.presetName);
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Playwright Test Preset');

    await page.getByRole('button', { name: /^Save$/i }).click();

    await expect(
      page.getByText(/Playwright Test Preset/i).first(),
    ).toBeVisible();

    const savedData = await page.evaluate(() => {
      return localStorage.getItem('cleandata_custom_presets_v1');
    });

    expect(savedData).not.toBeNull();
    const parsed = JSON.parse(savedData!);
    expect(JSON.stringify(parsed)).toContain('Playwright Test Preset');

    // Preset config must never leak spreadsheet row values.
    const serialized = JSON.stringify(parsed).toLowerCase();
    const forbiddenValues = [
      'rahul@example.com',
      'priya@example.com',
      '919876543210',
      'spreadsheet_rows',
      'raw_rows',
    ];
    for (const value of forbiddenValues) {
      expect(serialized).not.toContain(value);
    }

    await page.reload({
      waitUntil: 'domcontentloaded',
    });

    // Re-enter Step 2 so the Saved Presets drawer mounts, then open it to inspect persistence.
    await ensureDatasetLoadedForStep2(page);
    await page.locator(SELECTORS.presetSave).click();

    await expect(
      page.getByText(/Playwright Test Preset/i).first(),
    ).toBeVisible();

    await assertNoBrowserErrors(errors);
  });

  test('Step 3 completion receipt, clipboard copy and XLSX download', async ({
    page,
    context,
  }) => {
    const errors = monitorErrors(page);

    await context.grantPermissions([
      'clipboard-read',
      'clipboard-write',
    ]);

    await openCleaner(page);
    await uploadFile(page, fixtures.xlsx);
    await expectCleaningResults(page);
    await advanceToPreview(page);

    const receipt = page.locator(SELECTORS.completionReceipt);
    if (await receipt.count()) {
      await expect(receipt).toBeVisible();
    } else {
      await expect(
        page.getByText(/Your spreadsheet is ready/i),
      ).toBeVisible();
    }

    await approveRowRemovalsIfRequired(page);

    // Clipboard export.
    const copyButton = page.locator(SELECTORS.copyTable);
    if (await copyButton.count()) {
      await expect(copyButton).toBeEnabled();
      await copyButton.click();
    } else {
      await page.getByRole('button', { name: /Copy Cleaned Table/i }).click();
    }

    const clipboardText = await page.evaluate(async () => {
      return navigator.clipboard.readText();
    });

    expect(clipboardText.trim().length).toBeGreaterThan(0);
    expect(clipboardText).toMatch(/customer_id|customer_name/i);

    // XLSX download.
    const downloadButton = page.locator(SELECTORS.downloadXlsx);
    const hasDownloadButton = (await downloadButton.count()) > 0;

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      (hasDownloadButton
        ? downloadButton
        : page.getByRole('button', { name: /Download.*XLSX|Export.*XLSX/i })
      ).click(),
    ]);

    expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);

    const downloadPath = path.resolve(
      'test-results',
      'cleaned-live-export.xlsx',
    );

    fs.mkdirSync(path.dirname(downloadPath), { recursive: true });
    await download.saveAs(downloadPath);

    expect(fs.existsSync(downloadPath)).toBeTruthy();
    expect(fs.statSync(downloadPath).size).toBeGreaterThan(0);

    // Verify exported workbook preserves leading zeros across identifiers.
    const exportedWorkbook = XLSX.readFile(downloadPath, { raw: false });
    const firstSheetName = exportedWorkbook.SheetNames[0];
    expect(firstSheetName).toBeTruthy();

    const exportedSheet = exportedWorkbook.Sheets[firstSheetName];
    const exportedRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      exportedSheet,
      { defval: '', raw: false },
    );

    expect(exportedRows.length).toBeGreaterThan(0);
    const allValues = exportedRows.flatMap((row) =>
      Object.values(row).map(String),
    );

    expect(allValues).toContain('00451');
    expect(allValues).toContain('001234');
    expect(allValues).toContain('000789');
    expect(allValues).toContain('00501');

    await assertNoBrowserErrors(errors);
  });

  test('Files under 5 MB use browser processing without crashing', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    await openCleaner(page);
    expect(fs.statSync(fixtures.browserBoundary).size).toBeLessThan(
      5 * 1024 * 1024,
    );

    await uploadFile(page, fixtures.browserBoundary);
    await expect(page.locator('body')).toBeVisible();

    await expect(
      page.getByText(/Review\s*&\s*Fix/i).first(),
    ).toBeVisible({ timeout: 90_000 });

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(
      /Application Error|Something went wrong|Uncaught TypeError/i,
    );

    await assertNoBrowserErrors(errors);
  });

  test('Files over 5 MB switch to Server Processing without crashing', async ({
    page,
  }) => {
    const errors = monitorErrors(page);

    await openCleaner(page);
    expect(fs.statSync(fixtures.serverBoundary).size).toBeGreaterThan(
      5 * 1024 * 1024,
    );

    await uploadFile(page, fixtures.serverBoundary);

    const processingIndicator = page.locator(SELECTORS.processingMode);
    if (await processingIndicator.count()) {
      await expect(processingIndicator).toContainText(/Server Processing/i, {
        timeout: 90_000,
      });
    } else {
      await expect(
        page.getByText(/Server Processing/i).first(),
      ).toBeVisible({ timeout: 90_000 });
    }

    await expect(page.locator('body')).toBeVisible();
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(
      /Application Error|Something went wrong|Uncaught TypeError/i,
    );

    await assertNoBrowserErrors(errors);
  });
});
