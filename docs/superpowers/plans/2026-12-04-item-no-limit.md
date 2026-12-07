# No Limit Items and a Typed Quantity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every quantity control can be typed into, and an owner can mark an item **No limit**, which gifters can keep claiming while seeing who is already getting it.

**Architecture:** the typed number is a pure function plus a change to the one `QuantityStepper`. No limit is an additive `items.no_limit` flag; `remainingOf` takes the flag with the quantity and answers 99 for a flagged item, so claim checks and "taken" need no special cases. The web then adds the checkbox and the wording.

**Tech Stack:** Drizzle + Postgres, Zod contracts, NestJS, Next.js with React Hook Form, Vitest, Playwright. No new dependency.

**Spec:** [`docs/superpowers/specs/2026-12-04-item-no-limit-design.md`](../specs/2026-12-04-item-no-limit-design.md) (D119), approved by Ted on 2026-12-04.

## Global Constraints

- Everything in [AGENTS.md](../../../AGENTS.md) applies: ESM; `.js` relative imports in `api`, `contracts` and `e2e`; `import type` for types; exact pins; behavior changes written test-first; unit tests never touch Docker; web specs run without a DOM.
- The largest quantity, of an item or of one claim, stays **99**.
- `items.quantity` keeps its 1–99 check and its type. On a No limit item it is stored but means nothing.
- A No limit item never reads as taken, anywhere. `claimed` stays an unclamped sum.
- Nothing changes in what an owner sees before opting in to claim counts (D75), in locks, claim links or rate limits.
- Copy is verbatim from the spec's wording table, with typographic apostrophes (`’`).
- A migration works alongside the deployed API (expand, then contract).
- Four-layer `gh stack`, bottom to top: `docs/item-no-limit-design` (spec, this plan, roadmap row; already exists) → `feat/typed-quantity` (Task 1) → `feat/no-limit-api` (Tasks 2–3) → `feat/no-limit-web` (Tasks 4–5). `gh stack init` adopts existing branches. **The first `gh stack submit --open` needs Ted's approval.**
- Before a layer is called done, on that layer, with `nvm use`:

```bash
pnpm format:check
API_ORIGIN=http://localhost:3001 TURNSTILE_SITE_KEY=1x00000000000000000000AA pnpm turbo run lint typecheck test build
pnpm test:integration
pnpm test:e2e
```

## Review Focus

1. **Editing anything else on a No limit item keeps it No limit.** The edit form shares the create schema, which defaults `noLimit` to false, so the form must carry the item's value. *(Task 3 test: "keeps No limit through the edit form's schema"; Task 4 E2E)*
2. **Typing replaces the number.** Clicking the box showing 1 and typing 99 gives 99, not 19; browsers can drop a focus selection on mouseup. *(Task 1 E2E. Also worth a try on a real phone.)*
3. **The box never shows one number while another is sent**, for example after Enter on an empty box, or when a `409` resets a number mid-edit. *(Task 1 tests: `shownQuantity`, and the E2E save with an empty box)*
4. **Pasted junk** such as `1,000`, `-5`, `abc` or full-width digits never yields a value outside 1 to the maximum. *(Task 1 test: "reads only digits, two at most")*
5. **Claims past 99 in total** keep a No limit item claimable, and the owner's count says the true total. *(Task 3 integration test; Task 4 test: `ownerClaimLine`)*

---

### Task 1: A quantity you can type

Branch: `feat/typed-quantity`.

**Files:**
- Create: `apps/web/src/lib/typed-quantity.ts`, `apps/web/src/lib/typed-quantity.spec.ts`
- Modify: `apps/web/src/components/list/quantity-stepper.tsx`
- Modify tests: `e2e/tests/local/add-item.spec.ts`, `e2e/tests/local/claim.spec.ts`, `e2e/tests/local/gifts.spec.ts`

**Interfaces:**
- Produces:
  - `export interface Draft { text: string; value: number }`: what the box shows while being edited, and the value the form held when it was typed.
  - `export function typeQuantity(raw: string, max: number, held: number): { draft: Draft; value: number; clamped: boolean }`
  - `export function shownQuantity(draft: Draft | null, value: number): string`
  - `QuantityStepper`'s props are unchanged.

- [ ] **Step 1: Write the failing unit tests**

```ts
describe('typeQuantity (D119)', () => {
  it('takes a number in range as typed', () => {
    expect(typeQuantity('24', 99, 1)).toEqual({ draft: { text: '24', value: 24 }, value: 24, clamped: false });
  });

  it('snaps a number above the most allowed to the most', () => {
    expect(typeQuantity('9', 3, 1)).toEqual({ draft: { text: '3', value: 3 }, value: 3, clamped: true });
  });

  it.each(['', '0', '00', 'abc', '３'])('holds the last value while the box reads %j', (raw) => {
    expect(typeQuantity(raw, 99, 7).value).toBe(7);
  });

  it.each([
    ['1,000', '10'],
    ['-5', '5'],
    ['150', '15'],
    ['2.5', '25'],
    ['abc', ''],
  ])('reads only digits, two at most: %j shows %j', (raw, text) => {
    expect(typeQuantity(raw, 99, 1).draft.text).toBe(text);
  });
});

describe('shownQuantity', () => {
  it('shows the draft while the value is the one it was typed against', () => {
    expect(shownQuantity({ text: '', value: 7 }, 7)).toBe('');
  });

  it('drops a draft once the value changes from outside, as a 409 reset does', () => {
    expect(shownQuantity({ text: '', value: 7 }, 2)).toBe('2');
  });

  it('shows the value when there is no draft', () => {
    expect(shownQuantity(null, 4)).toBe('4');
  });
});
```

- [ ] **Step 2: Run them.** `pnpm --filter @wishlist/web test typed-quantity`. Expected: FAIL, the module doesn't exist.

- [ ] **Step 3: Implement `typed-quantity.ts`.** Digits are ASCII `0-9` only; strip the rest, then keep the first two.

- [ ] **Step 4: Run the unit tests again.** Expected: PASS.

- [ ] **Step 5: Update the E2E tests first.**

In `add-item.spec.ts`, the focus hand-off test asserts `toHaveValue('2')` on `page.getByRole('textbox', { name: 'How many' })` in place of the group's text. Add:

```ts
test('the quantity can be typed (D119)', async ({ page, baseURL }) => {
  await verifiedOwner(page, baseURL ?? '', 'typed');
  await page.goto('/list');
  await addThroughTheBox(page, 'https://hanker-e2e.invalid/kettle');
  await page.getByLabel('Title').fill('Enamel kettle');
  const many = page.getByRole('textbox', { name: 'How many' });
  await expect(many).toHaveValue('1');
  await many.click();
  await page.keyboard.type('99');
  await expect(many).toHaveValue('99');
  await expect(page.getByRole('button', { name: 'More' })).toBeDisabled();
  await many.fill('');
  await many.blur();
  await expect(many).toHaveValue('99');
  await many.fill('');
  await many.press('Enter');
  await expect(rowsOf(page).first()).toContainText('99 wanted');
});
```

In `claim.spec.ts` and `gifts.spec.ts`, every `locator('output')` with `toHaveText(n)` becomes the `How many` textbox with `toHaveValue(n)`. In "the stepper stops at what is left", also click the box, type `9`, and expect `2`.

- [ ] **Step 6: Run them.** `pnpm test:e2e add-item claim gifts`. Expected: FAIL, no textbox named "How many".

- [ ] **Step 7: Change `QuantityStepper`.**
  - "How many" becomes a `<label htmlFor={id}>` that keeps `labelId`; the group stays.
  - The `<output>` becomes `<input id={id} type="text" inputMode="numeric" autoComplete="off">`, 17px as now so iOS doesn't zoom, with the focus ring the other inputs use.
  - Hold `Draft | null` in state. `onChange` runs `typeQuantity(event.target.value, max, value)` and calls the prop's `onChange` only when the value differs. Blur, Enter and both buttons clear the draft.
  - Focus selects the whole number; stop the following mouseup from clearing the selection.
  - `<output>` announced changes, so keep a screen-reader-only `aria-live="polite"` text for button presses and clamps.

- [ ] **Step 8: Run the layer's full verification** (Global Constraints). Expected: all pass.

- [ ] **Step 9: Commit** `feat(web): type a quantity as well as stepping it`

---

### Task 2: The `no_limit` column and stats

Branch: `feat/no-limit-api`.

**Files:**
- Modify: `apps/api/src/db/schema.ts` (`items`)
- Create: `apps/api/drizzle/0009_item_no_limit.sql` and its `meta/` entries, generated
- Test: `apps/api/test/items-schema.int-spec.ts`, `apps/api/test/stats.int-spec.ts`

**Interfaces:**
- Produces: `items.noLimit`, `boolean('no_limit').notNull().default(false)`.

- [ ] **Step 1: Write the failing tests.** In `items-schema.int-spec.ts`: an item inserted without `no_limit` reads back `false`. In `stats.int-spec.ts`:

```ts
it('leaves No limit items out of the claimed and wanted units (D119)', async () => {
  await seed();
  const overview = async () => (await db.pool.query('select * from stats.overview')).rows[0];
  await db.pool.query('update items set no_limit = true where id = $1', [KETTLE]);
  expect(await overview()).toMatchObject({
    items: 4, claims: 3, claimed_units: 1, wanted_units: 3, claimed_share: '0.33', lists_with_claims: 2,
  });
  await db.pool.query('update items set no_limit = true where id = $1', [SCARF]);
  expect(await overview()).toMatchObject({
    claimed_units: 0, wanted_units: 2, claimed_share: '0.00', lists_with_claims: 2,
  });
});
```

- [ ] **Step 2: Run them.** `pnpm --filter @wishlist/api test:integration items-schema stats`. Expected: FAIL, column `no_limit` does not exist.

- [ ] **Step 3: Add the column and generate.** `pnpm --filter @wishlist/api db:generate --name item_no_limit`.

- [ ] **Step 4: Edit the generated SQL.** Start it with the two `SET LOCAL` timeout lines of `0008_convert_prices.sql`. After the `ALTER TABLE`, add `CREATE OR REPLACE VIEW stats.overview AS …`: the whole body from `0007_stats_views.sql`, with the same columns in the same order (that is what keeps the grant), and only these changes:

```sql
-- in the claimed CTE
SELECT i.wishlist_id, i.no_limit, least(sum(c.quantity), i.quantity) AS units
-- in the select list
(SELECT coalesce(sum(units), 0) FROM claimed WHERE NOT no_limit)::int AS claimed_units,
(SELECT coalesce(sum(quantity), 0) FROM items WHERE NOT no_limit)::int AS wanted_units,
(SELECT round(coalesce(sum(units), 0)::numeric
              / nullif((SELECT sum(quantity) FROM items WHERE NOT no_limit), 0), 2)
   FROM claimed WHERE NOT no_limit) AS claimed_share,
```

`lists_with_claims` still reads the whole CTE.

- [ ] **Step 5: Run the integration tests again, then squawk** with the pinned command in `.github/workflows/ci.yml`. Expected: PASS, including the existing `stats_reader` tests; squawk reports nothing.

- [ ] **Step 6: Commit** `feat(api): add a No limit flag to items`

---

### Task 3: No limit through contracts and the API

Branch: `feat/no-limit-api`.

**Files:**
- Modify: `packages/contracts/src/wishlist.ts`, `claims.ts`
- Modify: `apps/api/src/claims/{remaining,claim-change,claims.service,projection,queries}.ts`, `apps/api/src/gifts/gifts.service.ts`, `apps/api/src/wishlist/{item-columns,items.service}.ts`
- Modify (carry-through only): `apps/web/src/lib/{list-cache,add-input,share-copy,editor-claims}.ts`, `components/share/{gifter-footer,claim-sheet,owner-claim-status}.tsx`, `components/manage/change-claim-form.tsx`, `components/gifts/change-gift-form.tsx`
- Test: `packages/contracts/src/{claims,wishlist}.spec.ts`; `apps/api/src/claims/{remaining,projection}.spec.ts`; `apps/api/test/{claims,items}.int-spec.ts` and `test/support/lists.ts`; `apps/web/src/lib/{list-cache,add-input,share-copy}.spec.ts`

**Interfaces:**
- Consumes: `items.noLimit` (Task 2).
- Produces, in `contracts`:
  - `export const MAX_QUANTITY = 99;` used by `QuantitySchema`.
  - `export interface Wanted { quantity: number; noLimit: boolean | undefined }`. The key is required on purpose, so every caller has to supply it.
  - `export function remainingOf(item: Wanted, claimed: number): number`: `MAX_QUANTITY` when `noLimit`, else as today.
  - `export function mostFor(remaining: number, current: number): number`: `Math.min(MAX_QUANTITY, remaining + current)`.
  - `ItemSchema.noLimit: z.boolean().optional()`; `CreateItemRequestSchema.noLimit: z.boolean().default(false)`; `UpdateItemRequestSchema.noLimit: z.boolean().optional()`.
- Produces, in the API: `fitsNewClaim(requested: number, item: Wanted, claimed: number)`, `fitsChangedClaim(next: number, current: number, item: Wanted, claimed: number)`; `projectWishlist` requires `noLimit: boolean` on its items.
- Produces, in the web: `ItemFormValues.noLimit: boolean` (`prefill` false, `formValuesOf` `item.noLimit ?? false`); `ItemClaims.noLimit: boolean | undefined`, required.

- [ ] **Step 1: Write the failing contract and unit tests.**

```ts
// contracts/claims.spec.ts
it('a No limit item always has 99 left, however many are claimed (D119)', () => {
  expect(remainingOf({ quantity: 1, noLimit: true }, 0)).toBe(99);
  expect(remainingOf({ quantity: 1, noLimit: true }, 240)).toBe(99);
  expect(remainingOf({ quantity: 3, noLimit: false }, 2)).toBe(1);
  expect(remainingOf({ quantity: 3, noLimit: undefined }, 5)).toBe(0);
});

it('a changed claim holds at most 99', () => {
  expect(mostFor(99, 4)).toBe(99);
  expect(mostFor(1, 2)).toBe(3);
});

// contracts/wishlist.spec.ts
it('defaults a new item to limited, and leaves an unmentioned flag out of a PATCH', () => {
  expect(CreateItemRequestSchema.parse({ title: 'Kettle' }).noLimit).toBe(false);
  expect(UpdateItemRequestSchema.parse({ title: 'Kettle' })).not.toHaveProperty('noLimit');
});

// api remaining.spec.ts
it('never refuses a claim on a No limit item', () => {
  const card = { quantity: 1, noLimit: true };
  expect(fitsNewClaim(99, card, 500)).toBe(true);
  expect(fitsChangedClaim(99, 1, card, 500)).toBe(true);
});

// web add-input.spec.ts, with `item` a No limit Item
it('keeps No limit through the edit form’s schema', () => {
  expect(CreateItemRequestSchema.parse(formValuesOf(item)).noLimit).toBe(true);
});

// web share-copy.spec.ts
it('never calls a No limit item taken', () => {
  expect(isTaken(gifter({ noLimit: true, claims: [SUE, SAM] }))).toBe(false);
});
```

Also add: to `projection.spec.ts`, a No limit item with claims, giving a guest `remaining: 99` with the claims, an opted-in owner `remaining: 99` with the true `claimed`, and an opted-out owner neither; to `list-cache.spec.ts`, `appendItem` and `replaceItem` giving `remaining: 99` for a No limit item on an opted-in list. Existing calls move to the new signatures, existing items gain `noLimit: false`, and exact-shape assertions gain `noLimit: false`.

- [ ] **Step 2: Write the failing integration tests.** Add `setNoLimit(db: TestDatabase, itemId: string, on = true)` to `test/support/lists.ts`.

In `claims.int-spec.ts`, `describe('No limit items (D119)')`:
- two claims of 60 on one item both answer `201`, and the claims sum to 120;
- `GET /shared` gives that item `noLimit: true`, `remaining: 99` and both claims;
- `PATCH /claims/:manageToken` to quantity 99 answers `200`;
- after `setNoLimit(db, id, false)`, the item has `remaining: 0`, a new claim answers `409` with `remaining: 0`, and both claims are still there (D19).

In `items.int-spec.ts`: a create with `noLimit: true` answers it; a PATCH of only the title keeps it; `{ noLimit: false }` clears it; `GET /wishlist` for an owner who hasn't opted in has `noLimit` and neither `remaining` nor `claimed`. Existing exact item shapes (here, `shared.int-spec.ts`, `manage-claims.int-spec.ts` and any other the run shows) gain `noLimit: false`.

- [ ] **Step 3: Run both.** `pnpm turbo run test` and `pnpm test:integration`. Expected: FAIL on the new tests.

- [ ] **Step 4: Implement the contracts and the API.** `noLimit` joins `ITEM_COLUMNS` and `SHARED_ITEM_COLUMNS`, and the item selects in `claim-change.ts` and `claims.service.ts`. `items.service.ts` writes it on create and in `sentFields` (add it to `ItemChanges`, and fix the comment's field count). In `gifts.service.ts`, the fallback for a missing total is `remainingOf(row.item, 0)`.

- [ ] **Step 5: Carry it through the web, with no new UI or copy.** Pass `noLimit: item.noLimit` at every `remainingOf` and `ItemClaims` site; `appendItem` uses `remainingOf` with 0 claimed; both change forms' `max` is `Math.max(1, mostFor(remaining, current))`. Without `formValuesOf` carrying the flag, saving an edit would silently reset it.

- [ ] **Step 6: Run the layer's full verification.** Expected: all pass.

- [ ] **Step 7: Commit** `feat: No limit items in the contracts and API`

---

### Task 4: The owner's side

Branch: `feat/no-limit-web`.

**Files:**
- Create: `apps/web/src/components/list/no-limit-field.tsx`, `e2e/tests/local/no-limit.spec.ts`
- Modify: `apps/web/src/components/list/{item-fields,quantity-stepper,item-row}.tsx`, `apps/web/src/lib/editor-claims.ts`
- Test: `apps/web/src/lib/editor-claims.spec.ts`

**Interfaces:**
- Consumes: `ItemFormValues.noLimit`, `ItemSchema.noLimit` (Task 3).
- Produces: `QuantityStepper` gains `disabled?: boolean`; `NoLimitField({ form, id }: { form: ItemForm; id: string })`; `ownerClaimLine` and `ownerShareLines` take `noLimit` in their `Pick`.

- [ ] **Step 1: Write the failing tests**

```ts
describe('ownerClaimLine on a No limit item (D119)', () => {
  const card = { quantity: 1, noLimit: true };

  it.each([
    [0, { text: 'None claimed yet', kind: 'none' }],
    [3, { text: '3 claimed', kind: 'some' }],
    [120, { text: '120 claimed', kind: 'some' }],
  ])('%i claimed', (claimed, line) => {
    expect(ownerClaimLine({ ...card, claimed })).toEqual(line);
  });

  it('says nothing to an owner who has not opted in', () => {
    expect(ownerClaimLine(card)).toBeNull();
  });
});
```

`e2e/tests/local/no-limit.spec.ts`, one owner test: add an item through the box; set How many to 3; check **No limit**; expect the How many textbox and both buttons disabled; add it; the row says `No limit` and not `3 wanted`. Open the row, change only the title, save, reload: still `No limit`. Open it, uncheck, expect How many `3`, save: the row says `3 wanted`. Run `expectAccessible` with the box checked, and `expectNoSidewaysScroll` at `PHONE`.

- [ ] **Step 2: Run them.** `pnpm --filter @wishlist/web test editor-claims` and `pnpm test:e2e no-limit`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - `NoLimitField`: a native checkbox on the theme tokens, at least a 44px target, label `No limit`, hint `For things like gift cards, where more than one is welcome.` tied by `aria-describedby`; registered as `noLimit`.
  - `ItemFields`: add `noLimit` to `ITEM_FIELDS`, place the field under the Price and How many row, and pass `disabled={useWatch({ control, name: 'noLimit' })}` to the stepper, which disables the input and both buttons and dims.
  - `item-row.tsx`: a `No limit` badge where `N wanted` goes.
  - `ownerClaimLine`: the lines above when `noLimit`.

- [ ] **Step 4: Run the tests again.** Expected: PASS.

- [ ] **Step 5: Commit** `feat(web): mark an item No limit`

---

### Task 5: The gifter's side, and the spec

Branch: `feat/no-limit-web`.

**Files:**
- Modify: `apps/web/src/lib/{share-copy,editor-claims}.ts`, `components/share/{gifter-footer,claim-sheet}.tsx`, `components/manage/{manage-claim,change-claim-form}.tsx`, `components/gifts/change-gift-form.tsx`
- Modify: `docs/superpowers/specs/2026-10-07-wishlist-app-design.md`
- Test: `apps/web/src/lib/share-copy.spec.ts`, `e2e/tests/local/no-limit.spec.ts`

**Interfaces:**
- Consumes: `Wanted`, `ItemClaims.noLimit` (Task 3).
- Produces, in `share-copy.ts`:
  - `ItemClaims.wants: string` becomes `owner: string | null`, where null is the owner reading their own list ("You want", "You’re happy").
  - `claimedLine(quantity: number, item: Wanted, owner: string, name: string): string`
  - `yourClaimLine(quantity: number, item: Wanted, owner: string): string`
  - `stepperHint(max: number, noLimit: boolean | undefined): string | undefined`
  - `manageHint(remaining: number, current: number, noLimit: boolean | undefined): string | undefined`

- [ ] **Step 1: Write the failing tests.** Existing cases move to the new signatures with their expected strings unchanged.

```ts
describe('No limit copy (D119)', () => {
  const card = (extra: Partial<ItemClaims>) => gifter({ noLimit: true, ...extra });
  const wanted = { quantity: 1, noLimit: true };

  it('says more than one is welcome, and who is getting some', () => {
    expect(countLine(card({ claims: [] }))).toBe('Ada is happy to get more than one.');
    expect(countLine(card({ claims: [SUE] }))).toBe(
      'Ada is happy to get more than one. Aunt Sue is getting 1.',
    );
    const mine = claim('09', 'Priya', 2);
    expect(countLine(card({ claims: [mine], ownIds: new Set([mine.id]) }))).toBe(
      'Ada is happy to get more than one. You’re getting 2.',
    );
    expect(countLine(card({ claims: [SUE, mine], ownIds: new Set([mine.id]) }))).toBe(
      'Ada is happy to get more than one. Aunt Sue is getting 1 and you’re getting 2.',
    );
  });

  it('speaks to the owner on their own list', () => {
    expect(countLine({ owner: null, quantity: 1, noLimit: true })).toBe(
      'You’re happy to get more than one.',
    );
  });

  it('words a claim without a total', () => {
    expect(claimedLine(1, wanted, 'Ada', 'Sue')).toBe('As Sue.');
    expect(claimedLine(2, wanted, 'Ada', 'Sue')).toBe('2 of them, as Sue.');
    expect(yourClaimLine(1, wanted, 'Ada')).toBe('You’re getting this');
    expect(yourClaimLine(2, wanted, 'Ada')).toBe('You’re getting 2');
  });

  it('gives no "Up to" hint', () => {
    expect(stepperHint(99, true)).toBeUndefined();
    expect(manageHint(99, 2, true)).toBeUndefined();
  });
});
```

Add to `no-limit.spec.ts`: Ada has `Coffee card`, added through the API with `noLimit: true`, and Sam has claimed 1 through the API. A guest's card says `Ada is happy to get more than one. Sam is getting 1.`; the claim sheet shows no `Up to` text; after claiming as Priya the sheet says `As Priya.`; the card says `You’re getting 1`. The manage page says `You’re getting this` with no `Up to`. A second fresh guest sees `Sam is getting 1 and Priya is getting 1.`, the `I’ll get this` button, and no `Taken care of`.

- [ ] **Step 2: Run them.** `pnpm --filter @wishlist/web test share-copy` and `pnpm test:e2e no-limit`. Expected: FAIL.

- [ ] **Step 3: Implement** the signatures and the spec's wording table, and update the callers listed under Files.

- [ ] **Step 4: Amend the main spec** where the design's "Spec changes that ride with the build" lists: §2's item fields table and claim rules, §4's `items` table (`no_limit boolean NOT NULL DEFAULT false`), §5's item and claim responses, §7's claim flow and owner editor, and a **D119** row in the decision table linking the design, with the alternatives: a nullable quantity, a magic number, and hiding other gifters' claims.

- [ ] **Step 5: Run the layer's full verification.** Expected: all pass.

- [ ] **Step 6: Commit** `feat(web): keep No limit items claimable on the share page`
