import { describe, expect, it } from 'vitest';

import type { ShapedGlyph } from './pdf-font.ts';
import { getTextWidth } from './pdf-font.ts';

describe('getTextWidth', () => {
  it('returns 0 for empty array', () => {
    expect(getTextWidth([], 12)).toBe(0);
  });

  it('computes width from advance values', () => {
    const glyphs: ShapedGlyph[] = [
      { glyphId: 1, codePoints: [65], advance: 500 },
      { glyphId: 2, codePoints: [66], advance: 600 },
    ];
    expect(getTextWidth(glyphs, 10)).toBeCloseTo(11);
  });

  it('includes advanceAdjust in width', () => {
    const glyphs: ShapedGlyph[] = [
      { glyphId: 1, codePoints: [65], advance: 500, advanceAdjust: -50 },
      { glyphId: 2, codePoints: [66], advance: 600 },
    ];
    expect(getTextWidth(glyphs, 10)).toBeCloseTo(10.5);
  });

  it('ignores xOffset and yOffset', () => {
    const glyphs: ShapedGlyph[] = [{ glyphId: 1, codePoints: [65], advance: 500, xOffset: 100, yOffset: 200 }];
    expect(getTextWidth(glyphs, 10)).toBeCloseTo(5);
  });
});
