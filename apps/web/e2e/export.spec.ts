import { expect, type Page } from '@playwright/test';
import {
  CARD_COUNT,
  cardSvg,
  goTo,
  goToTopWord,
  lastExport,
  next,
  pngSize,
  recordExports,
  saveImage,
  settled,
  shareButton,
  startDemo,
  test,
  withoutShareSheet,
} from './helpers.ts';

/** Stands in for the system share sheet, which a test cannot operate. */
async function fakeShareSheet(
  page: Page,
  outcome: 'ok' | 'AbortError' | 'InvalidStateError' | 'NotAllowedError',
) {
  await page.addInitScript((result) => {
    const shared: File[] = [];
    Object.assign(window, { __shared: shared });
    Object.defineProperty(navigator, 'canShare', {
      value: (data?: ShareData) => (data?.files?.length ?? 0) > 0,
      configurable: true,
    });
    Object.defineProperty(navigator, 'share', {
      value: (data: ShareData) => {
        shared.push(...(data.files ?? []));
        return result === 'ok'
          ? Promise.resolve()
          : Promise.reject(new DOMException('stub', result));
      },
      configurable: true,
    });
  }, outcome);
}

const sharedCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shared: File[] }).__shared.length);

test('downloads a 1080x1920 PNG where sharing files is not possible', async ({ page }) => {
  await withoutShareSheet(page);
  await page.goto('/');
  await startDemo(page);
  await expect(shareButton(page)).toHaveText('Save image');
  const image = await saveImage(page);
  expect(image.name).toBe('bestie-recap-demo-2026-firstMessage.png');
  expect(pngSize(image.bytes)).toEqual({ width: 1080, height: 1920 });
});

test('exports every card at full size', async ({ page }) => {
  await withoutShareSheet(page);
  await page.goto('/');
  await startDemo(page);
  for (let i = 1; i <= CARD_COUNT; i++) {
    await settled(page);
    const image = await saveImage(page);
    expect(pngSize(image.bytes), image.name).toEqual({ width: 1080, height: 1920 });
    expect(image.name).not.toMatch(/dana|aida|coffee/i);
    await next(page);
  }
});

test('hands the share sheet a PNG of exactly what is on screen', async ({ page }) => {
  await fakeShareSheet(page, 'ok');
  await recordExports(page);
  await page.goto('/');
  await startDemo(page);
  await goTo(page, 2);
  await expect(shareButton(page)).toHaveText('Share image');
  await shareButton(page).click();

  const file = await page.evaluate(async () => {
    const [shared] = (window as unknown as { __shared: File[] }).__shared;
    if (!shared) throw new Error('nothing was shared');
    const bytes = new DataView(await shared.arrayBuffer());
    return {
      name: shared.name,
      type: shared.type,
      width: bytes.getUint32(16),
      height: bytes.getUint32(20),
    };
  });
  expect(file).toEqual({
    name: 'bestie-recap-demo-2026-totals.png',
    type: 'image/png',
    width: 1080,
    height: 1920,
  });
  expect(await lastExport(page)).toBe(await cardSvg(page));
});

for (const [refusal, meaning] of [
  ['AbortError', 'the share sheet was closed'],
  ['InvalidStateError', 'the share sheet is already open'],
] as const) {
  test(`does not download just because ${meaning}`, async ({ page }) => {
    await fakeShareSheet(page, refusal);
    await page.goto('/');
    await startDemo(page);
    let downloads = 0;
    page.on('download', () => downloads++);
    await shareButton(page).click();
    await expect.poll(() => sharedCount(page)).toBe(1);
    await page.waitForTimeout(500);
    expect(downloads).toBe(0);
  });
}

test('lets a failed export be tried again', async ({ page }) => {
  await withoutShareSheet(page);
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- re-bound by Reflect.apply
    const original = HTMLCanvasElement.prototype.toBlob;
    let failures = 1;
    HTMLCanvasElement.prototype.toBlob = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (failures-- > 0) args[0](null);
      else Reflect.apply(original, this, args);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try demo' }).click();
  await expect(page.getByRole('alert')).toBeVisible();

  await shareButton(page).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await settled(page);
  expect(pngSize((await saveImage(page)).bytes)).toEqual({ width: 1080, height: 1920 });
});

test('falls back to a download when sharing fails', async ({ page }) => {
  await fakeShareSheet(page, 'NotAllowedError');
  await page.goto('/');
  await startDemo(page);
  const image = await saveImage(page);
  expect(pngSize(image.bytes)).toEqual({ width: 1080, height: 1920 });
});

test('leaves the top word out of the image until it is switched on', async ({ page }) => {
  await withoutShareSheet(page);
  await recordExports(page);
  await page.goto('/');
  await startDemo(page);
  await goToTopWord(page);

  // "coffee" is the demo chat's top word.
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  const hidden = await saveImage(page);
  expect(await lastExport(page)).toBe(await cardSvg(page));
  expect(await lastExport(page)).not.toContain('coffee');
  expect(await page.content()).not.toContain('coffee');

  await page.getByRole('checkbox').check();
  await settled(page);
  const shown = await saveImage(page);
  expect(await lastExport(page)).toContain('>coffee</text>');
  expect(shown.bytes.equals(hidden.bytes)).toBe(false);

  await page.getByRole('checkbox').uncheck();
  await settled(page);
  const again = await saveImage(page);
  expect(again.bytes.equals(hidden.bytes)).toBe(true);
});

for (const [choice, expected] of [
  ['hide', 'Bestie'],
  ['nickname', 'Sunshine'],
] as const) {
  test(`${choice}: the friend's name is gone from every card and image`, async ({ page }) => {
    await withoutShareSheet(page);
    await recordExports(page);
    await page.goto('/');
    await startDemo(page);
    const before = await saveImage(page);

    await page.getByRole('button', { name: 'Name' }).click();
    await expect(page.getByRole('dialog').getByText('Demo · made-up chat')).toBeVisible();
    if (choice === 'hide') await page.getByLabel('Hide the name').check();
    else await page.getByLabel('Nickname', { exact: true }).fill('Sunshine');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await settled(page);

    const after = await saveImage(page);
    expect(after.bytes.equals(before.bytes)).toBe(false);

    for (let i = 1; i <= CARD_COUNT; i++) {
      await settled(page);
      const svg = await cardSvg(page);
      expect(svg).not.toContain('Dana');
      expect(svg).toContain(expected);
      expect(await lastExport(page)).toBe(svg);
      expect(await page.locator('img.card').getAttribute('alt')).not.toContain('Dana');
      await next(page);
    }
  });
}
