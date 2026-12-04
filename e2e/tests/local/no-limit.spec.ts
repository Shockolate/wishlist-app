import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll, PHONE } from '../../support/a11y.js';
import { addItemViaApi, verifiedOwner } from '../../support/owner.js';
import { claimViaApi, guest, shareTokenOf } from '../../support/share.js';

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

test('gifters see who is getting a No limit item, and can get it too (D119)', async ({
  page,
  browser,
  baseURL,
}) => {
  const base = baseURL ?? '';
  await verifiedOwner(page, base, 'no-limit-claim');
  const added = await addItemViaApi(page.request, base, { title: 'Coffee card', noLimit: true });
  const token = await shareTokenOf(page.request);
  // The owner can't claim on their own list: Sam claims from a browser of their own.
  const sam = await guest(browser, base);
  await claimViaApi(sam.request, base, token, added.id, { claimerName: 'Sam' });
  await sam.close();

  const first = await guest(browser, base);
  const priya = await first.newPage();
  await priya.setViewportSize(PHONE);
  await priya.goto(`/s/${token}`);
  const cardOn = (on: Page) => on.locator('li').filter({ hasText: 'Coffee card' });
  await expect(cardOn(priya)).toContainText('Ada is happy to get more than one. Sam is getting 1.');
  await cardOn(priya).getByRole('button', { name: 'I’ll get this' }).click();
  const sheet = priya.getByRole('dialog', { name: 'Coffee card' });
  await expect(sheet).toContainText('Ada is happy to get more than one. Sam is getting 1.');
  await expect(sheet).not.toContainText('Up to');
  await sheet.getByLabel('Your name').fill('Priya');
  await sheet.getByRole('button', { name: 'Claim it' }).click();
  const done = priya.getByRole('dialog', { name: 'You’re getting Coffee card' });
  await expect(done).toContainText('As Priya.');
  await expect(cardOn(priya)).toContainText(
    'Ada is happy to get more than one. Sam is getting 1 and you’re getting 1.',
  );
  await done.getByRole('button', { name: 'Back to Ada’s list' }).click();
  await cardOn(priya)
    .getByRole('link', { name: /^Change/ })
    .click();
  await expect(priya.getByRole('heading', { name: 'Your claim', exact: true })).toBeVisible();
  await expect(priya.getByRole('article')).toContainText('You’re getting this');
  await expect(priya.getByRole('textbox', { name: 'How many' })).toHaveValue('1');
  await expect(priya.getByText(/Up to/)).toHaveCount(0);
  await expectAccessible(priya);
  await expectNoSidewaysScroll(priya);
  await priya.getByRole('button', { name: 'Cancel my claim' }).click();
  const confirm = priya.getByRole('alertdialog', { name: 'Cancel your claim?' });
  await expect(confirm).toContainText('Coffee card stays on the list for others.');
  await confirm.getByRole('button', { name: 'Keep my claim' }).click();

  const second = await guest(browser, base);
  const kim = await second.newPage();
  await kim.goto(`/s/${token}`);
  await expect(cardOn(kim)).toContainText(
    'Ada is happy to get more than one. Sam is getting 1 and Priya is getting 1.',
  );
  await expect(cardOn(kim).getByRole('button', { name: 'I’ll get this' })).toBeVisible();
  await expect(cardOn(kim)).not.toContainText('Taken care of');

  await page.goto(`/s/${token}`);
  await expect(cardOn(page)).toContainText('You’re happy to get more than one.');
  await expect(cardOn(page)).not.toContainText('Priya');
  await first.close();
  await second.close();
});
