'use client';

import type { ItemForm } from './item-fields';

/** "No limit" (D119): the item never fills up, so How many is switched off while this is on. */
export function NoLimitField({ form, id }: { form: ItemForm; id: string }) {
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col">
      <label className="flex min-h-11 cursor-pointer items-center gap-2 self-start text-[15px] font-semibold">
        <input
          id={id}
          type="checkbox"
          aria-describedby={hintId}
          {...form.register('noLimit')}
          className="size-5 shrink-0 accent-foreground"
        />
        No limit
      </label>
      <p id={hintId} className="text-sm leading-snug text-muted-foreground">
        For things like gift cards, where more than one is welcome.
      </p>
    </div>
  );
}
