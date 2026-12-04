import { describe, expect, it } from 'vitest';
import { shownQuantity, typeQuantity } from './typed-quantity';

describe('typeQuantity (D119)', () => {
  it('takes a number in range as typed', () => {
    expect(typeQuantity('24', 99, 1)).toEqual({
      draft: { text: '24', value: 24 },
      value: 24,
      clamped: false,
    });
  });

  it('snaps a number above the most allowed to the most', () => {
    expect(typeQuantity('9', 3, 1)).toEqual({
      draft: { text: '3', value: 3 },
      value: 3,
      clamped: true,
    });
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
