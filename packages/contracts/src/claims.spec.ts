import { describe, expect, it } from 'vitest';
import {
  ClaimConflictProblemSchema,
  ClaimDetailsResponseSchema,
  ClaimerNameSchema,
  CreateClaimRequestSchema,
  CreateClaimResponseSchema,
  SharedWishlistResponseSchema,
  UpdateClaimRequestSchema,
  mostFor,
  remainingOf,
} from './claims.js';
import { ErrorCode } from './error-codes.js';
import { CAPABILITY_TOKEN_PATTERN } from './patterns.js';

const ID = '0199a3b2-0000-7000-8000-000000000001';
const TOKEN = 'abcdefghijklmnopqrstuv';
const ITEM = {
  id: ID,
  title: 'Kettle',
  url: null,
  imageUrl: null,
  priceText: '$40.00',
  note: null,
  quantity: 2,
};

describe('ClaimerNameSchema (spec §2: the display-name rule)', () => {
  it.each([
    [' Aunt Sue\n', 'Aunt Sue'],
    ['Zoë', 'Zoë'],
    ['\u{1F469}‍\u{1F373} Sam', '\u{1F469}‍\u{1F373} Sam'],
    ['می‌خواهم', 'می‌خواهم'],
  ])('keeps %j as %j (Review Focus 4)', (input, stored) => {
    expect(ClaimerNameSchema.parse(input)).toBe(stored);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['only Hangul fillers', '\u3164\u3164'],
    ['51 characters', 'a'.repeat(51)],
    ['a right-to-left override', 'Sue‮eus'],
    ['a newline inside', 'Aunt\nSue'],
  ])('refuses a name that is %s', (_label, input) => {
    expect(ClaimerNameSchema.safeParse(input).success).toBe(false);
  });
});

describe('CreateClaimRequestSchema (spec §5)', () => {
  it('claims one unless told otherwise', () => {
    expect(CreateClaimRequestSchema.parse({ claimerName: 'Sue' })).toEqual({
      claimerName: 'Sue',
      quantity: 1,
    });
  });

  it('takes the manage token the claim sheet minted (D42)', () => {
    expect(CreateClaimRequestSchema.parse({ claimerName: 'Sue', manageToken: TOKEN })).toEqual({
      claimerName: 'Sue',
      quantity: 1,
      manageToken: TOKEN,
    });
    expect(CreateClaimRequestSchema.parse({ claimerName: 'Sue' })).not.toHaveProperty(
      'manageToken',
    );
  });

  it.each(['', 'short', `${TOKEN}x`, 'abcdefghijklmnopqrst+/'])(
    'refuses a manage token that is not 22 base64url characters: %j',
    (manageToken) => {
      expect(CreateClaimRequestSchema.safeParse({ claimerName: 'Sue', manageToken }).success).toBe(
        false,
      );
    },
  );

  it.each([0, 100, 1.5, '2'])('refuses a quantity of %j', (quantity) => {
    expect(CreateClaimRequestSchema.safeParse({ claimerName: 'Sue', quantity }).success).toBe(
      false,
    );
  });
});

describe('UpdateClaimRequestSchema (spec §5)', () => {
  it('takes a new name, a new quantity, or both', () => {
    expect(UpdateClaimRequestSchema.parse({ claimerName: ' Sam ' })).toEqual({
      claimerName: 'Sam',
    });
    expect(UpdateClaimRequestSchema.parse({ quantity: 2 })).toEqual({ quantity: 2 });
  });

  it('refuses a change that changes nothing', () => {
    expect(UpdateClaimRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('the public responses (spec §5)', () => {
  it('let the share page leave claim data out entirely (spec §5.1)', () => {
    const parsed = SharedWishlistResponseSchema.parse({
      title: "Ada's wishlist",
      ownerDisplayName: 'Ada',
      viewerIsOwner: true,
      ownerSeesClaims: false,
      items: [ITEM],
    });
    expect(parsed.items[0]).not.toHaveProperty('remaining');
    expect(parsed.items[0]).not.toHaveProperty('claims');
  });

  it('carry the list’s tags and each item’s tagIds on the share page, and stay valid without them', () => {
    const base = {
      title: "Ada's wishlist",
      ownerDisplayName: 'Ada',
      viewerIsOwner: false,
      ownerSeesClaims: false,
    };
    expect(SharedWishlistResponseSchema.parse({ ...base, items: [ITEM] })).not.toHaveProperty(
      'tags',
    );
    const parsed = SharedWishlistResponseSchema.parse({
      ...base,
      tags: [{ id: ID, name: 'Home' }],
      items: [{ ...ITEM, tagIds: [ID] }],
    });
    expect(parsed.tags).toEqual([{ id: ID, name: 'Home' }]);
    expect(parsed.items[0]?.tagIds).toEqual([ID]);
  });

  it('carry what is left and who is getting what when the viewer may see them', () => {
    const parsed = SharedWishlistResponseSchema.parse({
      title: "Ada's wishlist",
      ownerDisplayName: 'Ada',
      viewerIsOwner: false,
      ownerSeesClaims: false,
      items: [{ ...ITEM, remaining: 1, claims: [{ id: ID, claimerName: 'Sue', quantity: 1 }] }],
    });
    expect(parsed.items[0]?.remaining).toBe(1);
    expect(parsed.items[0]?.claims).toEqual([{ id: ID, claimerName: 'Sue', quantity: 1 }]);
  });

  it('return the manage link with a new claim', () => {
    const parsed = CreateClaimResponseSchema.parse({
      claim: { id: ID, claimerName: 'Sue', quantity: 1 },
      manageToken: TOKEN,
      manageUrl: `https://hanker.dev/c/${TOKEN}`,
    });
    expect(parsed.manageToken).toBe(TOKEN);
  });

  it('give the claimer the item without anyone else’s claims (spec §5.1)', () => {
    const parsed = ClaimDetailsResponseSchema.parse({
      claim: { id: ID, claimerName: 'Sue', quantity: 1 },
      item: ITEM,
      wishlistTitle: "Ada's wishlist",
      ownerDisplayName: 'Ada',
      remaining: 1,
      shareUrl: `https://hanker.dev/s/${TOKEN}`,
      ownerSeesClaims: false,
    });
    expect(Object.keys(parsed.item).sort()).toEqual(
      ['id', 'imageUrl', 'note', 'priceText', 'quantity', 'title', 'url'].sort(),
    );
  });

  it('strip a tagIds sent on the item: the claimer sees no tags (Plan 7a ruling 2)', () => {
    const parsed = ClaimDetailsResponseSchema.parse({
      claim: { id: ID, claimerName: 'Sue', quantity: 1 },
      item: { ...ITEM, tagIds: [ID] },
      wishlistTitle: "Ada's wishlist",
      ownerDisplayName: 'Ada',
      remaining: 1,
      shareUrl: `https://hanker.dev/s/${TOKEN}`,
      ownerSeesClaims: false,
    });
    expect(parsed.item).not.toHaveProperty('tagIds');
  });

  it('read how many are left from a 409', () => {
    const problem = {
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      code: ErrorCode.CLAIM_EXCEEDS_REMAINING,
      requestId: 'r1',
      remaining: 0,
    };
    expect(ClaimConflictProblemSchema.parse(problem).remaining).toBe(0);
  });
});

describe('the tag error codes (Plan 7a)', () => {
  it('are stable strings', () => {
    expect(ErrorCode.TAG_NAME_TAKEN).toBe('TAG_NAME_TAKEN');
    expect(ErrorCode.TAG_LIMIT_REACHED).toBe('TAG_LIMIT_REACHED');
    expect(ErrorCode.ITEM_TAG_LIMIT_REACHED).toBe('ITEM_TAG_LIMIT_REACHED');
  });
});

describe('CAPABILITY_TOKEN_PATTERN (spec §4)', () => {
  it.each([TOKEN, 'A-_0123456789abcdefghi'])('matches %j', (token) => {
    expect(CAPABILITY_TOKEN_PATTERN.test(token)).toBe(true);
  });

  it.each([
    'abcdefghijklmnopqrstu',
    'abcdefghijklmnopqrstuvw',
    'abcdefghijklmnopqrstu.',
    'abcdefghijklmnopqrstu=',
    '',
  ])('refuses %j', (token) => {
    expect(CAPABILITY_TOKEN_PATTERN.test(token)).toBe(false);
  });
});

describe('remainingOf (spec §2)', () => {
  it('is what the owner wants less what is claimed, never below 0', () => {
    expect(remainingOf({ quantity: 3, noLimit: false }, 1)).toBe(2);
    expect(remainingOf({ quantity: 2, noLimit: false }, 2)).toBe(0);
    expect(remainingOf({ quantity: 1, noLimit: false }, 3)).toBe(0);
  });

  it('a No limit item always has 99 left, however many are claimed (D119)', () => {
    expect(remainingOf({ quantity: 1, noLimit: true }, 0)).toBe(99);
    expect(remainingOf({ quantity: 1, noLimit: true }, 240)).toBe(99);
    expect(remainingOf({ quantity: 3, noLimit: false }, 2)).toBe(1);
    expect(remainingOf({ quantity: 3, noLimit: undefined }, 5)).toBe(0);
  });
});

describe('mostFor', () => {
  it('a changed claim holds at most 99', () => {
    expect(mostFor(99, 4)).toBe(99);
    expect(mostFor(1, 2)).toBe(3);
  });
});
