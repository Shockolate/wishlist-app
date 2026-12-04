// What the "How many" box does with what's typed into it (D119). Pure, because web specs run
// without a DOM.

/** What the box shows while being edited, and the value the form held when it was typed. */
export interface Draft {
  text: string;
  value: number;
}

/**
 * Typed or pasted text, read as a quantity: ASCII digits only, two at most. A number above `max`
 * becomes `max`. While the box is empty or 0 the form keeps `held`, the last valid number.
 */
export function typeQuantity(
  raw: string,
  max: number,
  held: number,
): { draft: Draft; value: number; clamped: boolean } {
  const text = raw.replace(/[^0-9]/g, '').slice(0, 2);
  const typed = Number(text);
  if (typed > max) return { draft: { text: String(max), value: max }, value: max, clamped: true };
  const value = typed === 0 ? held : typed;
  return { draft: { text, value }, value, clamped: false };
}

/**
 * The box's text. A draft only stands while the form still holds the value it was typed against:
 * a change from outside, such as a 409 resetting the number, shows that number instead.
 */
export function shownQuantity(draft: Draft | null, value: number): string {
  return draft && draft.value === value ? draft.text : String(value);
}
