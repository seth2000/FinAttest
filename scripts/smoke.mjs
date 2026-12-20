import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baseUrl = 'http://127.0.0.1:4174/';
const capture = process.argv.includes('--capture');
const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');

const browserCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const executablePath = browserCandidates.find((candidate) => existsSync(candidate));

if (!executablePath) {
  console.error('No Chrome/Edge executable found. Set CHROME_PATH to run this smoke test.');
  process.exit(1);
}

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--strictPort', '--port', '4174'],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
);
let serverLog = '';
server.stdout.on('data', (chunk) => {
  serverLog += chunk.toString();
});
server.stderr.on('data', (chunk) => {
  serverLog += chunk.toString();
});

async function waitForServer() {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // The preview process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Vite preview did not start.\n${serverLog}`);
}

function step(name) {
  console.log(`  ✓ ${name}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  const captureElement = async (locator, path) => {
    const header = page.locator('.site-header');
    await header.evaluate((element) => {
      element.style.visibility = 'hidden';
    });
    try {
      await locator.screenshot({ path });
    } finally {
      await header.evaluate((element) => {
        element.style.visibility = '';
      });
    }
  };
  const auditAccessibility = async (label) => {
    // Let colour transitions settle so axe checks the resting interface.
    await page.waitForTimeout(250);
    await page.addScriptTag({ path: axePath });
    const violations = await page.evaluate(async () => {
      const result = await globalThis.axe.run(document, {
        resultTypes: ['violations'],
        rules: {
          region: { enabled: true },
        },
      });
      return result.violations;
    });
    const serious = violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    );
    assert.equal(
      serious.length,
      0,
      `${label}: axe found ${serious.length} serious/critical violation(s):\n${serious
        .map(
          (violation) =>
            `- ${violation.id} (${violation.impact}): ${violation.nodes
              .slice(0, 5)
              .map((node) => node.target.join(' '))
              .join(', ')}`,
        )
        .join('\n')}`,
    );
    step(`axe-core reports no serious or critical accessibility violations: ${label}`);
  };

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.title(), 'FinAttest — Evidence before comparison');
  assert.match(await page.locator('h1').innerText(), /Comparable numbers/);
  assert.equal(await page.locator('.issuer-card').count(), 4);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
  step('the static bundle loads at desktop width without console errors or overflow');
  await auditAccessibility('default snapshot');

  if (capture) {
    await mkdir(path.join(root, 'docs/images'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'docs/images/overview.png') });
  }

  assert.match(await page.getByTestId('issuer-card-GRP_MRDN').innerText(), /\$972m/);
  assert.match(await page.getByTestId('issuer-card-GRP_CFF').innerText(), /\$957m/);
  assert.match(await page.getByTestId('issuer-card-GRP_KNS').innerText(), /Review required/);
  assert.match(await page.getByTestId('issuer-card-GRP_AURE').innerText(), /Not applicable/);
  assert.equal(await page.getByTestId('issuer-card-GRP_KNS').locator('.grade-letter').count(), 0);
  step('EBITDA shows two usable values, one blocked calculation and one non-answer');

  const defaultFlags = await page.locator('.flag-row code').allInnerTexts();
  assert.deepEqual(defaultFlags, [
    'ACCOUNTING_BASIS_DIFFERS',
    'LEASE_MODEL_DIFFERS',
    'EXPENSE_VIEW_DIFFERS',
    'PERIOD_MISALIGNED',
    'SINGLE_SOURCE_EVIDENCE',
  ]);
  assert.match(await page.locator('.verdict-chip').innerText(), /use with caution/i);
  step('the comparability lens explains five tracked differences for Meridian vs Cedar');

  if (capture) {
    await page.locator('#decision').scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const section = document.querySelector('#decision');
      window.scrollTo({
        top: section.getBoundingClientRect().top + window.scrollY - 76,
        behavior: 'instant',
      });
    });
    await page.screenshot({ path: path.join(root, 'docs/images/decision.png') });
    await captureElement(page.locator('.lens-board'), path.join(root, 'docs/images/comparability.png'));
  }

  await page.getByTestId('issuer-card-GRP_KNS').click();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('.workpaper-tab.is-active .tab-name').innerText(), 'Kanso');
  assert.match(await page.locator('.formula-readout').innerText(), /Review required/);
  assert.equal(await page.locator('.evidence-file h3').innerText(), 'Operating profit');
  assert.equal(await page.locator('.source-card').count(), 2);
  assert.equal(await page.locator('.conflict-callout').count(), 1);
  assert.match(await page.locator('.source-conflict').innerText(), /21,600/);
  assert.match(await page.locator('.source-primary').innerText(), /21,800/);
  assert.match(await page.locator('.term-conflict').innerText(), /conflict/i);
  step('a source conflict reaches the working paper and blocks the formula term');
  await auditAccessibility('Kanso conflict');

  if (capture) {
    await captureElement(page.locator('.workpaper'), path.join(root, 'docs/images/kanso-conflict.png'));
  }

  await page.getByLabel('Point-in-time snapshot').selectOption('pre-revision');
  assert.match(await page.getByTestId('issuer-card-GRP_MRDN').innerText(), /Not available/);
  assert.match(await page.getByTestId('issuer-card-GRP_CFF').innerText(), /\$941m/);
  assert.match(await page.getByTestId('issuer-card-GRP_KNS').innerText(), /Not available/);
  assert.equal(await page.locator('.time-travel-banner').count(), 1);
  await page.getByTestId('workpaper-tab-GRP_CFF').click();
  assert.match(await page.locator('.formula-readout').innerText(), /\$941m/);
  assert.equal(await page.locator('.revision-row').count(), 0);
  assert.equal(await page.locator('.filing-chip').count(), 1);
  assert.equal(await page.getByTestId('issuer-card-GRP_CFF').locator('.grade-letter').innerText(), 'B');
  step('the earlier snapshot restores the $941m original and hides the later revision');
  await auditAccessibility('earlier snapshot with Cedar open');

  if (capture) {
    await captureElement(page.locator('.workpaper'), path.join(root, 'docs/images/history-cedar.png'));
  }

  await page.getByLabel('Point-in-time snapshot').selectOption('current');
  await page.getByTestId('metric-tab-GROSS_MARGIN').click();
  assert.match(await page.getByTestId('issuer-card-GRP_MRDN').innerText(), /Not applicable/);
  assert.match(await page.getByTestId('issuer-card-GRP_CFF').innerText(), /35\.4%/);
  assert.match(await page.getByTestId('issuer-card-GRP_KNS').innerText(), /Not applicable/);
  assert.match(await page.locator('.verdict-chip').innerText(), /not comparable yet/i);
  assert.equal(await page.getByTestId('flag-VALUE_UNAVAILABLE').count(), 1);
  step('gross margin refuses both by-nature presenters and turns the pair lens into a blocker');
  await auditAccessibility('gross margin and blocker flags');

  await page.getByTestId('metric-tab-EBITDA_STD').click();
  await page.getByLabel('Issuer B').selectOption('GRP_AURE');
  assert.equal(await page.getByTestId('flag-TEMPLATE_MISMATCH').count(), 1);
  assert.equal(await page.getByTestId('flag-VALUE_UNAVAILABLE').count(), 1);
  assert.match(await page.locator('.verdict-chip').innerText(), /not comparable yet/i);
  await page.getByLabel('Issuer A').selectOption('GRP_AURE');
  assert.equal(await page.getByLabel('Issuer A').inputValue(), 'GRP_AURE');
  assert.equal(await page.getByLabel('Issuer B').inputValue(), 'GRP_MRDN');
  step('the bank is blocked by template mismatch and choosing the same issuer swaps the pair');

  await page.getByLabel('Point-in-time snapshot').selectOption('pre-revision');
  await page.getByLabel('Point-in-time snapshot').selectOption('current');
  await page.getByTestId('issuer-card-GRP_CFF').click();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('.workpaper-tab.is-active .tab-name').innerText(), 'Cedar & Finch');
  assert.equal(await page.locator('.evidence-file h3').innerText(), 'Operating profit');
  await page.getByTestId('fact-row-REVENUE').click();
  assert.equal(await page.locator('.evidence-file h3').innerText(), 'Revenue');
  assert.equal(await page.locator('.revision-row').count(), 2);
  assert.match(await page.locator('.revision-list').innerText(), /rebate accrual/);
  assert.match(await page.locator('.source-primary').innerText(), /4,836\.0/);
  step('the working paper exposes both Cedar revisions and the revised source excerpt');

  if (capture) {
    await page.getByTestId('fact-row-OPERATING_PROFIT').click();
    await page.locator('#working-paper').scrollIntoViewIfNeeded();
    await captureElement(page.locator('.workpaper'), path.join(root, 'docs/images/working-paper.png'));
  }

  await page.locator('#formula-lab').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Add back impairment' }).click();
  let results = await page.locator('.lab-result-row').allInnerTexts();
  assert.match(results[0], /\$1\.07bn/);
  assert.match(results[1], /\$981m/);
  assert.match(results[2], /Review required/);
  assert.match(results[3], /Not applicable/);
  await page.getByTestId('draft-formula-input').fill('OPERATING_PROFIT + (');
  assert.match(await page.locator('.formula-error').innerText(), /Formula error/);
  assert.equal(await page.locator('.lab-result-row').count(), 0);
  await page.getByTestId('draft-formula-input').fill('REVENUE');
  await page.getByRole('button', { name: 'Percent', exact: true }).click();
  assert.match(await page.locator('.lab-result-row').first().innerText(), /Review required/);
  assert.match(await page.locator('.lab-result-row').first().innerText(), /output unit/i);
  await page.getByRole('button', { name: 'Draft margin' }).click();
  results = await page.locator('.lab-result-row').allInnerTexts();
  assert.match(results[0], /35\.5%/);
  assert.match(results[1], /19\.8%/);
  assert.match(results[2], /Review required/);
  step('the formula sandbox recalculates, rejects invalid syntax, and keeps conflict gates');

  if (capture) {
    await page.getByRole('button', { name: 'Standard EBITDA' }).click();
    await captureElement(page.locator('.lab-shell'), path.join(root, 'docs/images/formula-lab.png'));
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const mobileOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    mobileOverflow.scrollWidth <= mobileOverflow.clientWidth + 1,
    `mobile overflow: ${JSON.stringify(mobileOverflow)}`,
  );
  assert.ok(await page.getByLabel('Point-in-time snapshot').isVisible());
  assert.equal(await page.locator('.metric-tab').count(), 3);
  await auditAccessibility('390px mobile overview');
  if (capture) {
    await page.screenshot({ path: path.join(root, 'docs/images/mobile.png') });
  }
  step('the 390px mobile layout has no horizontal overflow and keeps primary controls');

  assert.deepEqual(errors, [], `browser errors:\n${errors.join('\n')}`);
  console.log('Smoke test: PASS');
} finally {
  await browser?.close();
  server.kill();
}
