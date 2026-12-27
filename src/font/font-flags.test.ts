import type { Font } from '@ralfstx/opentype';
import { describe, expect, it } from 'vitest';

import { deriveFontFlags } from './font-flags.ts';

const SYMBOLIC = 1 << 2;
const SERIF = 1 << 1;
const SCRIPT = 1 << 3;

describe('deriveFontFlags', () => {
  it('sets the serif flag for font classes with serifs', () => {
    expect(deriveFontFlags(fontWithFamilyClass(1, 0))).toBe(SYMBOLIC | SERIF);
    expect(deriveFontFlags(fontWithFamilyClass(5, 2))).toBe(SYMBOLIC | SERIF);
    expect(deriveFontFlags(fontWithFamilyClass(7, 1))).toBe(SYMBOLIC | SERIF);
  });

  it('sets the script flag for script fonts', () => {
    expect(deriveFontFlags(fontWithFamilyClass(10, 3))).toBe(SYMBOLIC | SCRIPT);
  });

  it('ignores the subclass of other font classes', () => {
    expect(deriveFontFlags(fontWithFamilyClass(0, 5))).toBe(SYMBOLIC);
    expect(deriveFontFlags(fontWithFamilyClass(8, 2))).toBe(SYMBOLIC);
    expect(deriveFontFlags(fontWithFamilyClass(8, 10))).toBe(SYMBOLIC);
  });
});

function fontWithFamilyClass(classId: number, subclassId: number): Font {
  return { style: 'normal', tables: { 'OS/2': { sFamilyClass: (classId << 8) | subclassId } } } as unknown as Font;
}
