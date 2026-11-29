'use client';

import type { Tag } from '@wishlist/contracts';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { shownLine, tagChipLabel } from '@/lib/share-copy';
import {
  bandCount,
  listCurrency,
  matches,
  NO_FILTERS,
  orderTags,
  tagCount,
  type BandId,
  type FilterItem,
  type Filters,
} from '@/lib/share-filters';
import { ChevronDownIcon } from '@/components/list/icons';
import { cn } from '@/lib/utils';
import { PILL_HIT, pillCount, pillFace } from './filter-pill';
import { PricePanel, PricePill, usePriceMenu } from './share-price-menu';
import { CARD } from './share-card';
import { useRowOverflow } from './use-row-overflow';

// The fade on a scrolling row's ends that hide chips, so a cut-off chip reads as "more this way"
// rather than as broken layout. A mask, not an overlay, so it fades whatever is behind the row.
const FADE = {
  both: '[mask-image:linear-gradient(to_right,transparent,black_2.5rem,black_calc(100%-2.5rem),transparent)]',
  start: '[mask-image:linear-gradient(to_right,transparent,black_2.5rem)]',
  end: '[mask-image:linear-gradient(to_left,transparent,black_2.5rem)]',
} as const;

const toggled = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/**
 * The share page's cards with the filter row above them (design §4, D62): tags narrow with AND,
 * price bands widen with OR. The row is in the server HTML, drawn as the first client render draws
 * it (no filters on), so the cards don't move when the island hydrates. Without JavaScript, CSS
 * hides it: `noscript:` is `@media (scripting: none)`, a media query in the stylesheet, so no
 * `<noscript>` markup or inline style is needed. The page is then the plain list. Filtered-out
 * cards are hidden, not unmounted (Plan 7b ruling 2), so a card's own state survives, and the
 * filters live here, above the server render, so the `router.refresh()` after a claim keeps them.
 */
export function ShareFilterList({
  label,
  tags,
  items,
  cards,
}: {
  /** The list's accessible name. */
  label: string;
  tags: readonly Tag[];
  /** In the same order as `cards`. */
  items: readonly FilterItem[];
  cards: readonly { id: string; node: ReactNode }[];
}) {
  const [picked, setPicked] = useState<Filters>(NO_FILTERS);
  const { open, panelId, pillRef, panelRef, toggle } = usePriceMenu();
  const rowRef = useRef<HTMLDivElement | null>(null);

  const currency = useMemo(() => listCurrency(items), [items]);
  const chips = useMemo(
    () =>
      orderTags(
        tags.filter((tag) => items.some((item) => item.tagIds?.includes(tag.id))),
        items,
      ),
    [tags, items],
  );
  // A refresh can take a tag, or the list's currency, away. A filter on something no longer
  // offered would hide cards with no chip left to undo it, so it's dropped.
  const filters: Filters = {
    tagIds: picked.tagIds.filter((id) => chips.some((tag) => tag.id === id)),
    bands: currency === null ? [] : picked.bands,
  };
  const shown = new Set(items.filter((item) => matches(item, filters, currency)).map((i) => i.id));
  const active = filters.tagIds.length > 0 || filters.bands.length > 0;
  const hasRow = chips.length > 0 || currency !== null;
  const overflow = useRowOverflow(rowRef, chips);
  const fade =
    overflow.start && overflow.end
      ? FADE.both
      : overflow.start
        ? FADE.start
        : overflow.end
          ? FADE.end
          : undefined;
  // An arrow pages the row by most of its width, leaving a chip's worth of overlap for context.
  const page = (direction: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    // `behavior: 'smooth'` ignores the reduced-motion setting that CSS scrolling honors.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({
      left: direction * row.clientWidth * 0.8,
      behavior: still ? 'instant' : 'smooth',
    });
  };

  // Commits the change first, so the row's buttons are enabled or disabled as it leaves them, then
  // gives focus to the row's first enabled button. Focusing before the commit could land on a chip
  // the change is about to enable (a no-op), and focus would drop to the page.
  const pickThenFocusRow = (next: Filters) => {
    flushSync(() => setPicked(next));
    rowRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  };
  // The Clear button pressed goes with the line, so focus goes to the start of the row.
  const clear = () => pickThenFocusRow(NO_FILTERS);

  return (
    <>
      {hasRow ? (
        <div className="relative mt-5 noscript:hidden">
          <div
            ref={rowRef}
            role="group"
            aria-label="Filter the list"
            className={cn(
              '-mx-4 flex gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-x-visible sm:px-0 [&::-webkit-scrollbar]:hidden',
              fade,
            )}
          >
            {currency !== null ? (
              <PricePill
                ref={pillRef}
                open={open}
                panelId={panelId}
                onToggle={toggle}
                bands={filters.bands}
                currency={currency}
              />
            ) : null}
            {chips.map((tag) => {
              const count = tagCount(items, filters, currency, tag.id);
              const on = filters.tagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={tagChipLabel(tag.name, count)}
                  disabled={count === 0 && !on}
                  onClick={() => {
                    const next = { ...filters, tagIds: toggled(filters.tagIds, tag.id) };
                    // A chip a refresh has emptied is disabled once it's off, which would drop
                    // focus to the page.
                    if (on && count === 0) pickThenFocusRow(next);
                    else setPicked(next);
                  }}
                  className={PILL_HIT}
                >
                  <span className={pillFace(on)}>
                    {/* The space keeps the visible text within the aria-label (WCAG 2.5.3). */}
                    {tag.name} <span className={pillCount(on)}>{count}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <RowArrow side="start" shown={overflow.start} onClick={() => page(-1)} />
          <RowArrow side="end" shown={overflow.end} onClick={() => page(1)} />
          {currency !== null ? (
            <PricePanel
              ref={panelRef}
              open={open}
              panelId={panelId}
              bands={filters.bands}
              currency={currency}
              anyCount={bandCount(items, filters, currency, 'any')}
              countOf={(band: BandId) => bandCount(items, filters, currency, band)}
              onToggle={(band) => setPicked({ ...filters, bands: toggled(filters.bands, band) })}
              onAny={() => setPicked({ ...filters, bands: [] })}
            />
          ) : null}
        </div>
      ) : null}
      {hasRow ? (
        <div
          className={cn('flex flex-wrap items-center gap-x-3 noscript:hidden', active && 'mt-1')}
        >
          <p role="status" className="text-[15px] text-muted-foreground">
            {active ? shownLine(shown.size, items.length) : ''}
          </p>
          {active ? (
            <Button variant="link" className="min-h-11" onClick={clear}>
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}
      {active && shown.size === 0 ? (
        <div className="mt-4 rounded-card border border-input/30 bg-placeholder p-5">
          <p className="text-[15px]">Nothing on the list matches these filters.</p>
          <Button variant="secondary" size="compact" className="mt-3" onClick={clear}>
            Clear filters
          </Button>
        </div>
      ) : null}
      <ol
        aria-label={label}
        className={cn('flex flex-col gap-4', hasRow ? 'mt-4 noscript:mt-6' : 'mt-6')}
      >
        {cards.map(({ id, node }) => (
          <li key={id} hidden={!shown.has(id)} className={CARD}>
            {node}
          </li>
        ))}
      </ol>
    </>
  );
}

/**
 * A mouse's way along a narrow row, which a wheel scrolls past (design §4). Touch screens swipe,
 * so it shows only for a fine pointer, and only below `sm`, where the row scrolls rather than
 * wraps. Keyboard focus already brings each chip into view, so it is hidden from assistive tech
 * and kept out of the tab order rather than being a second way to reach the same chips.
 */
function RowArrow({
  side,
  shown,
  onClick,
}: {
  side: 'start' | 'end';
  shown: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-row-scroll={side}
      onClick={onClick}
      className={cn(
        'absolute top-1/2 z-10 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-input/30 bg-card text-foreground shadow-[0_2px_8px_rgba(30,27,24,0.16)] hover:bg-placeholder',
        side === 'start' ? '-left-2' : '-right-2',
        shown && 'max-sm:pointer-fine:flex',
      )}
    >
      <span className={side === 'start' ? 'rotate-90' : '-rotate-90'}>
        <ChevronDownIcon />
      </span>
    </button>
  );
}
