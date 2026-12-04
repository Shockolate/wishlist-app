'use client';

import { useRef, useState } from 'react';
import { shownQuantity, typeQuantity, type Draft } from '@/lib/typed-quantity';
import { cn } from '@/lib/utils';
import { MinusIcon, PlusIcon } from './icons';

const MIN = 1;
const MAX = 99;
const STEP = 'inline-flex size-11 items-center justify-center rounded-control disabled:opacity-30';

/**
 * "How many": 1–99 (spec §2), or fewer where less is left. The number can be typed or stepped
 * (D119). A button press, or a typed number cut to the most, is also announced.
 */
export function QuantityStepper({
  id,
  value,
  onChange,
  max = MAX,
  hint,
  disabled = false,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  max?: number;
  hint?: string | undefined;
  /** Switched off, as on a No limit item (D119): the number is kept. */
  disabled?: boolean;
}) {
  const labelId = `${id}-label`;
  const hintId = hint ? `${id}-hint` : undefined;
  const fewer = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [announced, setAnnounced] = useState('');
  // Set by focus, so the mouseup of the same click doesn't drop the selection focus just made.
  const justFocused = useRef(false);
  // A button that disables itself drops focus to <body>; hand it to the other one first.
  const step = (next: number) => {
    setDraft(null);
    setAnnounced(String(next));
    onChange(next);
    if (next <= MIN) more.current?.focus();
    if (next >= max) fewer.current?.focus();
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label id={labelId} htmlFor={id} className="text-[15px] font-semibold">
        How many
      </label>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={hintId}
        className={cn(
          'flex h-12 items-center rounded-control border-[1.5px] border-input bg-card',
          disabled && 'opacity-50',
        )}
      >
        <button
          type="button"
          ref={fewer}
          aria-label="Fewer"
          disabled={disabled || value <= MIN}
          onClick={() => step(value - 1)}
          className={STEP}
        >
          <MinusIcon />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          aria-describedby={hintId}
          value={shownQuantity(draft, value)}
          onChange={(event) => {
            const typed = typeQuantity(event.target.value, max, value);
            setDraft(typed.draft);
            setAnnounced(typed.clamped ? String(typed.value) : '');
            if (typed.value !== value) onChange(typed.value);
          }}
          onFocus={(event) => {
            event.target.select();
            justFocused.current = true;
          }}
          onMouseUp={(event) => {
            if (justFocused.current) event.preventDefault();
            justFocused.current = false;
          }}
          onBlur={() => {
            justFocused.current = false;
            setDraft(null);
          }}
          // Enter submits without a blur: the box shows what is about to be sent.
          onKeyDown={(event) => {
            if (event.key === 'Enter') setDraft(null);
          }}
          className="h-11 w-11 rounded-control bg-transparent text-center text-[17px] font-semibold text-foreground"
        />
        <button
          type="button"
          ref={more}
          aria-label="More"
          disabled={disabled || value >= max}
          onClick={() => step(value + 1)}
          className={STEP}
        >
          <PlusIcon />
        </button>
      </div>
      <span aria-live="polite" className="sr-only">
        {announced}
      </span>
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
