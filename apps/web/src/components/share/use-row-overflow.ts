'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

export interface RowOverflow {
  /** Chips are hidden off the row's start. */
  start: boolean;
  /** Chips are hidden off the row's end. */
  end: boolean;
}

const NONE: RowOverflow = { start: false, end: false };

/**
 * Which ends of a sideways-scrolling row hide chips. Both are false in the server render and the
 * first client render, so hydration matches; the effect then measures. A row that wraps (wide
 * screens) never overflows, so both stay false there.
 */
export function useRowOverflow(
  rowRef: RefObject<HTMLElement | null>,
  /** Changes whenever the row's set of chips does, so new chips are observed too. */
  chips: unknown,
): RowOverflow {
  const [overflow, setOverflow] = useState<RowOverflow>(NONE);

  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    // A pixel of slack: zoomed pages give fractional scroll positions.
    const start = row.scrollLeft > 1;
    const end = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
    setOverflow((was) => (was.start === start && was.end === end ? was : { start, end }));
  }, [rowRef]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    measure();
    row.addEventListener('scroll', measure, { passive: true });
    // The row's own size changes with the window and the breakpoint; its chips' sizes change
    // with their counts and the fonts loading, which the row's box alone wouldn't show.
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of Array.from(row.children)) observer.observe(child);
    return () => {
      row.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [rowRef, measure, chips]);

  return overflow;
}
