import { describe, expect, it } from 'vitest';
import {
  cancelClaimLine,
  claimButtonLabel,
  claimCancelledLine,
  claimedLine,
  countLine,
  isTaken,
  joinNames,
  manageHint,
  mineOf,
  ownerSeesLine,
  ownStripText,
  shownLine,
  stepperHint,
  tagChipLabel,
  takenLine,
  yourClaimLine,
  type ItemClaims,
} from './share-copy';

const claim = (id: string, claimerName: string, quantity = 1) => ({
  id: `00000000-0000-4000-8000-0000000000${id}`,
  claimerName,
  quantity,
});
const limited = (quantity: number) => ({ quantity, noLimit: false });
const SUE = claim('01', 'Aunt Sue');
const SAM = claim('02', 'Sam');
const PRIYA = claim('03', 'Priya');
const gifter = (extra: Partial<ItemClaims>): ItemClaims => ({
  owner: 'Ada',
  quantity: 1,
  noLimit: undefined,
  ...extra,
});

describe('share page copy', () => {
  it('joins names the way people say them', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['Sue'])).toBe('Sue');
    expect(joinNames(['Sue', 'Sam'])).toBe('Sue and Sam');
    expect(joinNames(['Sue', 'Sam', 'Jo'])).toBe('Sue, Sam and Jo');
  });

  it('tells gifters which way the owner’s setting is (D40)', () => {
    expect(ownerSeesLine('Ada', false)).toBe(
      'Ada can’t see who’s getting what, so the surprise is safe.',
    );
    expect(ownerSeesLine('Ada', true)).toBe(
      'Ada can see how many are claimed, but never who’s getting them.',
    );
  });

  it('says nothing about one unclaimed item, and how many are wanted when it’s more', () => {
    expect(countLine(gifter({ claims: [] }))).toBeNull();
    expect(countLine(gifter({ quantity: 3, claims: [] }))).toBe('Ada wants 3.');
    expect(countLine({ owner: null, quantity: 3, noLimit: false })).toBe('You want 3.');
  });

  it('says who is getting some, and how many are left', () => {
    expect(countLine(gifter({ quantity: 3, claims: [SAM] }))).toBe(
      'Ada wants 3. Sam is getting 1, so 2 are left.',
    );
    expect(countLine(gifter({ quantity: 4, claims: [SAM, claim('04', 'Jo', 2)] }))).toBe(
      'Ada wants 4. Sam is getting 1 and Jo is getting 2, so 1 is left.',
    );
  });

  it('calls this browser’s own claim “you”', () => {
    const item = gifter({ quantity: 3, claims: [SAM, PRIYA], ownIds: new Set([PRIYA.id]) });
    expect(countLine(item)).toBe(
      'Ada wants 3. Sam is getting 1 and you’re getting 1, so 1 is left.',
    );
    expect(mineOf(item)).toBe(1);
    expect(countLine(gifter({ quantity: 3, claims: [PRIYA], ownIds: new Set([PRIYA.id]) }))).toBe(
      'Ada wants 3. You’re getting 1, so 2 are left.',
    );
  });

  it('has no count line once nothing is left, and says who is getting it', () => {
    const taken = gifter({ claims: [SUE] });
    expect(isTaken(taken)).toBe(true);
    expect(countLine(taken)).toBeNull();
    expect(takenLine(taken)).toBe('Taken care of: Aunt Sue is getting this');
    expect(takenLine(gifter({ quantity: 2, claims: [SUE, SAM] }))).toBe(
      'Taken care of: Aunt Sue and Sam are getting this',
    );
    // One person's two claims are one name.
    expect(takenLine(gifter({ quantity: 2, claims: [SAM, claim('05', 'Sam')] }))).toBe(
      'Taken care of: Sam is getting this',
    );
  });

  it('counts an owner who wanted fewer than were claimed as taken (D19)', () => {
    expect(isTaken(gifter({ quantity: 1, claims: [claim('06', 'Sam', 3)] }))).toBe(true);
  });

  it('never calls an item taken when the viewer may not see claims (spec §5.1)', () => {
    expect(isTaken({ owner: null, quantity: 1, noLimit: false })).toBe(false);
    expect(mineOf({ owner: null, quantity: 1, noLimit: false })).toBe(0);
  });
});

describe('claim sheet copy', () => {
  it('never calls a No limit item taken (D119)', () => {
    expect(isTaken(gifter({ noLimit: true, claims: [SUE, SAM] }))).toBe(false);
  });

  it('hints at the most you can claim, but not when it’s one', () => {
    expect(stepperHint(2, false)).toBe('Up to 2');
    expect(stepperHint(1, undefined)).toBeUndefined();
  });

  it('names the button for the last one after someone got there first', () => {
    expect(claimButtonLabel(2, false)).toBe('Claim it');
    expect(claimButtonLabel(1, false)).toBe('Claim it');
    expect(claimButtonLabel(2, true)).toBe('Claim it');
    expect(claimButtonLabel(1, true)).toBe('Claim the last one');
  });

  it('says what was claimed, and as whom', () => {
    expect(claimedLine(1, limited(3), 'Ada', 'Priya')).toBe('1 of the 3 Ada wants, as Priya.');
    expect(claimedLine(1, limited(1), 'Ada', 'Priya')).toBe('As Priya.');
    expect(ownStripText(2)).toBe('You’re getting 2');
  });
});

describe('manage page copy', () => {
  it('says how much of the item is yours', () => {
    expect(yourClaimLine(1, limited(3), 'Ada')).toBe('You’re getting 1 of the 3 Ada wants');
    expect(yourClaimLine(1, limited(1), 'Ada')).toBe('You’re getting this');
  });

  it('says how high the claim can go, and how many are still unclaimed (spec §2)', () => {
    expect(manageHint(1, 1, false)).toBe('Up to 2, with 1 still unclaimed');
    expect(manageHint(2, 1, false)).toBe('Up to 3, with 2 still unclaimed');
    expect(manageHint(0, 2, false)).toBe('Up to 2');
  });
});

describe('No limit copy (D119)', () => {
  const card = (extra: Partial<ItemClaims>) => gifter({ noLimit: true, ...extra });
  const wanted = { quantity: 1, noLimit: true };
  const mine = claim('09', 'Priya', 2);
  const ownIds = new Set([mine.id]);

  it('says more than one is welcome, and who is getting some', () => {
    expect(countLine(card({ claims: [] }))).toBe('Ada is happy to get more than one.');
    expect(countLine(card({ claims: [SUE] }))).toBe(
      'Ada is happy to get more than one. Aunt Sue is getting 1.',
    );
    expect(countLine(card({ claims: [mine], ownIds }))).toBe(
      'Ada is happy to get more than one. You’re getting 2.',
    );
    expect(countLine(card({ claims: [SUE, mine], ownIds }))).toBe(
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

  it('never says a cancelled claim puts the item back: it never left', () => {
    expect(cancelClaimLine('Coffee card', true)).toBe('Coffee card stays on the list for others.');
    expect(claimCancelledLine('Coffee card', 'Ada', true)).toBe(
      'Coffee card is still on Ada’s list for others to get.',
    );
  });

  it('gives no “Up to” hint', () => {
    expect(stepperHint(99, true)).toBeUndefined();
    expect(manageHint(99, 2, true)).toBeUndefined();
  });
});

describe('cancelling copy', () => {
  it('says a limited item goes back on the list', () => {
    expect(cancelClaimLine('Kettle', false)).toBe('Kettle goes back on the list for someone else.');
    expect(claimCancelledLine('Kettle', 'Ada', undefined)).toBe(
      'Kettle is back on Ada’s list for someone else to get.',
    );
  });
});

describe('filter row copy', () => {
  it('names a chip with its count', () => {
    expect(tagChipLabel('Garden', 1)).toBe('Garden, 1 item');
    expect(tagChipLabel('Kitchen gadgets', 4)).toBe('Kitchen gadgets, 4 items');
    expect(tagChipLabel('Books', 0)).toBe('Books, 0 items');
  });

  it('says how many items are shown', () => {
    expect(shownLine(3, 26)).toBe('3 of 26 items');
    expect(shownLine(1, 1)).toBe('1 of 1 items');
  });
});
