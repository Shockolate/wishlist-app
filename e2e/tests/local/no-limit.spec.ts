import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll, PHONE } from '../../support/a11y.js';
import { verifiedOwner } from '../../support/owner.js';

const rowsOf = (page: Page) =>
  page.getByRole('list', { name: 'Your items, most wanted first' }).getByRole('listitem');
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const titleButton = (page: Page, title: string) =>
  page.getByRole('button', { name: new RegExp(`^${title}`) });

test('an owner marks an item No limit, keeps it through an edit, and takes it off (D119)', async ({
  page,
  baseURL,
}) => {
  await verifiedOwner(page, baseURL ?? '', 'no-limit');
  await page.setViewportSize(PHONE);
  await page.goto('/list');
  await page.getByLabel('Add to your list').fill('Coffee gift card');
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  const many = page.getByRole('textbox', { name: 'How many' });
  const noLimit = page.getByRole('checkbox', { name: 'No limit' });
  const fewer = page.getByRole('button', { name: 'Fewer' });
  const more = page.getByRole('button', { name: 'More' });
  await many.fill('3');
  await expect(noLimit).toHaveAccessibleDescription(
    'For things like gift cards, where more than one is welcome.',
  );
  await noLimit.check();
  await expect(many).toBeDisabled();
  await expect(fewer).toBeDisabled();
  await expect(more).toBeDisabled();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Add to list' }).click();
  await expect(status(page, 'Added “Coffee gift card”.')).toBeVisible();
  const row = rowsOf(page).first();
  await expect(row).toContainText('No limit');
  await expect(row).not.toContainText('3 wanted');
  await expectNoSidewaysScroll(page);

  await titleButton(page, 'Coffee gift card').click();
  await expect(noLimit).toBeChecked();
  await page.getByLabel('Title', { exact: true }).fill('Bakery gift card');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page, 'Saved “Bakery gift card”.')).toBeVisible();
  await page.reload();
  await expect(row).toContainText('No limit');

  await titleButton(page, 'Bakery gift card').click();
  await noLimit.uncheck();
  await expect(many).toBeEnabled();
  await expect(many).toHaveValue('3');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page, 'Saved “Bakery gift card”.')).toBeVisible();
  await expect(row).toContainText('3 wanted');
  await expect(row).not.toContainText('No limit');
});
