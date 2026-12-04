import { remainingOf, type Claim, type Wanted } from '@wishlist/contracts';

// The sentences the share page builds from claim numbers (spec §7, the Plan 4b mockups). Pure, so
// the server render and the browser say the same thing.

/** "Sue", "Sue and Sam", "Sue, Sam and Jo". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const isAre = (count: number) => (count === 1 ? 'is' : 'are');
const total = (claims: readonly Claim[]) => claims.reduce((sum, claim) => sum + claim.quantity, 0);

/** What gifters are told about the owner's spoiler setting (D40). */
export function ownerSeesLine(owner: string, ownerSeesClaims: boolean): string {
  return ownerSeesClaims
    ? `${owner} can see how many are claimed, but never who’s getting them.`
    : `${owner} can’t see who’s getting what, so the surprise is safe.`;
}

/** An item's claims as one viewer sees them. */
export interface ItemClaims extends Wanted {
  /** The owner's name, as a gifter reads it ("Ada wants"). Null on the owner's own page ("You want"). */
  owner: string | null;
  /** Absent when the viewer may not see claims (spec §5.1). */
  claims?: readonly Claim[];
  /** The claims this browser made (D45). */
  ownIds?: ReadonlySet<string>;
}

/** How many this browser is getting. */
export function mineOf({ claims = [], ownIds }: ItemClaims): number {
  return total(claims.filter((claim) => ownIds?.has(claim.id)));
}

/** Whether nothing is left to claim. Claims the viewer may not see never make an item taken. */
export function isTaken(item: ItemClaims): boolean {
  return item.claims !== undefined && remainingOf(item, total(item.claims)) === 0;
}

/** "Ada wants 3.", or on a No limit item "Ada is happy to get more than one." (D119). */
function wantLine({ owner, quantity, noLimit }: ItemClaims): string | null {
  if (noLimit) return `${owner === null ? 'You’re' : `${owner} is`} happy to get more than one.`;
  if (quantity <= 1) return null;
  return `${owner === null ? 'You want' : `${owner} wants`} ${quantity}.`;
}

/**
 * The line on an item that's still wanted: how many, who is getting some, and how many are left.
 * A No limit item has nothing left to count down (D119). Null when there's nothing worth saying
 * (one wanted and nobody has claimed it) or nothing is left.
 */
export function countLine(item: ItemClaims): string | null {
  const { noLimit, claims = [], ownIds } = item;
  const want = wantLine(item);
  if (claims.length === 0) return want;
  const remaining = remainingOf(item, total(claims));
  if (remaining === 0) return null;
  const parts = claims
    .filter((claim) => !ownIds?.has(claim.id))
    .map((claim) => `${claim.claimerName} is getting ${claim.quantity}`);
  const mine = mineOf(item);
  if (mine > 0) parts.push(`you’re getting ${mine}`);
  const getting = capitalize(joinNames(parts));
  const who = noLimit ? `${getting}.` : `${getting}, so ${remaining} ${isAre(remaining)} left.`;
  return want ? `${want} ${who}` : who;
}

/** The line on an item nobody can claim any more: who is getting it. */
export function takenLine({ claims = [] }: ItemClaims): string {
  const names = [...new Set(claims.map((claim) => claim.claimerName))];
  return `Taken care of: ${joinNames(names)} ${isAre(names.length)} getting this`;
}

/**
 * Under the claim sheet's stepper: the most you can claim. Nothing to say when it's one, or on a
 * No limit item, whose 99 is only the most one claim may hold (D119).
 */
export function stepperHint(max: number, noLimit: boolean | undefined): string | undefined {
  return !noLimit && max > 1 ? `Up to ${max}` : undefined;
}

/** The claim sheet's button. After a 409 leaves one, it says so (the Plan 4b mockups). */
export function claimButtonLabel(max: number, afterConflict: boolean): string {
  return afterConflict && max === 1 ? 'Claim the last one' : 'Claim it';
}

/** Under "You're getting …" once a claim is made. A No limit item has no total to name (D119). */
export function claimedLine(quantity: number, item: Wanted, owner: string, name: string): string {
  if (item.noLimit) return quantity > 1 ? `${quantity} of them, as ${name}.` : `As ${name}.`;
  return item.quantity > 1
    ? `${quantity} of the ${item.quantity} ${owner} wants, as ${name}.`
    : `As ${name}.`;
}

/** The card's strip for this browser's own claim. */
export function ownStripText(mine: number): string {
  return `You’re getting ${mine}`;
}

/** On the manage page's card: how much of the item is yours. */
export function yourClaimLine(quantity: number, item: Wanted, owner: string): string {
  if (item.noLimit) return quantity > 1 ? ownStripText(quantity) : 'You’re getting this';
  return item.quantity > 1
    ? `You’re getting ${quantity} of the ${item.quantity} ${owner} wants`
    : 'You’re getting this';
}

/**
 * Under the manage page's stepper: what's left plus what the claim holds (spec §2). A No limit
 * item has nothing to say (D119).
 */
export function manageHint(
  remaining: number,
  current: number,
  noLimit: boolean | undefined,
): string | undefined {
  if (noLimit) return undefined;
  const most = `Up to ${remaining + current}`;
  return remaining > 0 ? `${most}, with ${remaining} still unclaimed` : most;
}

/** What the cancel confirmation says. A No limit item never left the list (D119). */
export function cancelClaimLine(title: string, noLimit: boolean | undefined): string {
  return noLimit
    ? `${title} stays on the list for others.`
    : `${title} goes back on the list for someone else.`;
}

/** Once the claim is cancelled. */
export function claimCancelledLine(
  title: string,
  owner: string,
  noLimit: boolean | undefined,
): string {
  return noLimit
    ? `${title} is still on ${owner}’s list for others to get.`
    : `${title} is back on ${owner}’s list for someone else to get.`;
}

/** A tag chip's accessible name: "Garden, 1 item", "Kitchen gadgets, 4 items". */
export function tagChipLabel(name: string, count: number): string {
  return `${name}, ${count} ${count === 1 ? 'item' : 'items'}`;
}

/** The filter row's live line: how many of the list's items the filters leave showing. */
export function shownLine(shown: number, total: number): string {
  return `${shown} of ${total} items`;
}
