# No limit items, and a quantity you can type (D119)

Status: approved by Ted, 2026-12-04.

## Why

Feedback from a tester:

> It would be nice for some items if there was no limit, like for “repeatable” gifts, like gift cards. Or at least make it easy to type 99 in the quantity box. I think you can only press the + right now.

Both halves are right. "How many" is a − / + stepper whose number can't be typed. And 99 is a poor stand-in for "no limit": gifters read "Ada wants 99.", then "Sue is getting 1, so 98 are left."

## Goals

- Anyone using the quantity control (the owner's add and edit forms; the gifter's claim sheet, manage page and Your gifts) can type the number.
- An owner can mark an item **No limit**. It never becomes "Taken care of", however much is claimed.
- Gifters see who is already getting a No limit item, and can claim it anyway.

## Non-goals

- Gift card amounts, or any money value on a claim.
- Raising the cap of 99, for items or for one claim.
- A limit per gifter. One claim per item per browser stays as it is (Plan 4b rule 6).
- Detecting gift cards, or setting No limit automatically.
- Filtering or sorting by No limit.

## Anti-goals

- A No limit item that reads as taken anywhere.
- Any change to what an owner sees before opting in to claim counts (D75).
- A migration or deploy step that changes, frees or loses an existing claim.

## Approaches

Typing has one sensible form: make the number an input between the existing buttons. For storing No limit:

| Approach | For | Against |
|---|---|---|
| **Separate flag, `items.no_limit`** (chosen) | Purely additive. `quantity` keeps its type, and response schemas strip unknown keys, so old tabs keep parsing. Turning it off restores the earlier number | Two fields can seem to disagree; code that reads `quantity` alone is wrong |
| Nullable `items.quantity` | One field, no contradictory state, and the type forces every reader to handle it | Changes an existing response field to `number \| null`: an old client fails validation on the whole list if one item has it, unless this ships in two releases |
| A magic number, such as `quantity = 0` | No new column | Still needs a constraint change, and a missed check gives a wrong answer with no error |

Ted picked the flag (2026-12-04).

For what the next gifter sees after a claim, Ted picked **showing who is getting it** over hiding other gifters' claims. Hiding them is simpler, but gifters couldn't coordinate, and it would differ from partly claimed items.

## Design

Ted decided the flag and that gifters see who is getting a No limit item. The details below are Claude's calls.

### Typed quantity

One component, `QuantityStepper`, serves every form.

- The number becomes a text input with a numeric keypad, still labelled "How many". The − and + buttons and their focus hand-off stay.
- Focusing it selects the whole number, so typing replaces it.
- It takes digits only, two at most.
- A number above the most allowed becomes the most allowed as it is typed. On gifter forms the "Up to N" hint says why.
- It may be empty or 0 while being edited. On blur it returns to the last valid number, and a save in that state sends the last valid number.
- Changes made with the buttons are still announced to screen readers.

### Data and API

- Migration: `items.no_limit boolean NOT NULL DEFAULT false`. Existing items are unchanged.
- `items.quantity` keeps its 1–99 check. While `no_limit` is on, it is stored but means nothing. The edit form sends it along as usual.
- Contracts: items in responses gain `noLimit`, optional for expand/contract (absent means false). That covers the owner's item, the shared item, and the item inside `GET /claims` and `GET /me/gifts`. `CreateItemRequest` defaults it to false; `UpdateItemRequest` leaves it alone when omitted.
- `remainingOf` takes the item's `quantity` and `noLimit` instead of a bare quantity, so the compiler finds every caller. For a No limit item it returns 99, whatever is claimed.
- So `remaining` on a No limit item is always 99: the most one claim may hold. A new or changed claim never gets `409 CLAIM_EXCEEDS_REMAINING`. A change form's most is `min(99, remaining + current)`, which also holds for limited items.
- `claimed` stays the sum of the claims, and may pass 99.
- Locks, claim links, rate limits and the privacy projection don't change.

### Switching an item

- **Limited to No limit:** claims are untouched, and the item can be claimed again if it was taken.
- **No limit to limited:** claims are untouched. If more is claimed than the number, this is D19's existing case: gifters see it as taken, and an opted-in owner sees "3 of 1 claimed". The edit isn't refused, because refusing would reveal claims.

### Owner's form

A **No limit** checkbox goes with "How many", on both add and edit, for link items and ideas. New items start unchecked. While it is checked, the stepper is disabled.

```
Price [ $25        ]   How many [ − | 1 | + ]   (dimmed)
[x] No limit
    For things like gift cards, where more than one is welcome.
```

### Wording

All of this is Claude's proposal; change any of it.

| Where | No limit item |
|---|---|
| Share card, nothing claimed | "Ada is happy to get more than one." |
| Share card, claimed | "Ada is happy to get more than one. Sue is getting 1." With the viewer's own: "… Sue is getting 1 and you’re getting 2." No "so N are left" |
| Share card button and own strip | As today: "I’ll get this", or "You’re getting 2" with Change |
| Claim sheet, change forms | The stepper goes to 99, with no "Up to" hint |
| Claim sheet, after claiming | "As Sue." for 1; "2 of them, as Sue." for more |
| Manage page card | "You’re getting this" for 1; "You’re getting 2" for more |
| Owner's list row | A "No limit" badge where "N wanted" goes |
| Owner's own share page | "You’re happy to get more than one." |
| Owner claim line, opted in | "None claimed yet", or "3 claimed". Never the taken style |
| Cancel confirmation (proposed in the build) | "Coffee card stays on the list for others." |
| Claim cancelled page (proposed in the build) | "Coffee card is still on Ada’s list for others to get." |
| Your gifts, Let it go (proposed in the build) | "Others can still get this for Ada." |

The three rows marked "proposed in the build" were added after the design was approved, because the existing sentences say the item goes back on the list. Ted hasn't approved them.

Your gifts cards already show only the gifter's own number, so they don't change. Share preview images and tag suggestions don't use quantity.

### Stats

`stats.overview` is replaced with the same columns, which keeps `stats_reader`'s grant:

- `claimed_units`, `wanted_units` and `claimed_share` leave No limit items out, since they have no wanted number.
- `claims`, `items` and `lists_with_claims` still count them.

`stats.claims_weekly` doesn't change.

### Rollout

- Production already migrates, then deploys the API, then the web, so the new web doesn't meet the old API in a normal deploy.
- A tab opened before the deploy shows a No limit item as an ordinary item with its stored number, possibly as taken, until reloaded. Saving from an old edit form leaves the flag alone.
- A rollback shows No limit items as limited. Nothing is lost.

## Spec changes that ride with the build

In the [main design](2026-10-07-wishlist-app-design.md): the item fields table and claim rules (§2), the `items` table (§4), the item and claim responses (§5), the claim flow and owner editor (§7), and decision **D119**.

## Testing

Test-first, as usual:

- Unit: `remainingOf`, the claim-fit rules, the projection, each wording function, and the typed-number rules as a pure function (web specs run without a DOM).
- Integration: claims on a No limit item succeed past a total of 99; raising a claim succeeds; switching off gives D19's behaviour; an update that omits `noLimit` keeps it; an owner who hasn't opted in gets no claim fields; the stats figures.
- E2E: type a quantity in the owner's form; mark an item No limit, claim it as two gifters, and see it stay claimable. Existing tests that read the stepper's `<output>` move to the input.

## Delivery

Three stacked layers:

1. Typed quantity (web only).
2. Migration, contracts, API and stats. Web call sites change only as far as the new `remainingOf` needs.
3. Web No limit: checkbox and wording.

## Left to the builder

The checkbox's styling (there is no checkbox in `components/ui` yet), how button changes are announced, test layout, and whether the seeded previews gain a No limit item.
