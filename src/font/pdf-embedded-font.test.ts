import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFName } from '../core/pdf-name.ts';
import { write } from '../core/test-utils.ts';
import { PDFContext } from '../document/pdf-context.ts';
import { PDFEmbeddedFont } from './pdf-embedded-font.ts';

async function loadFont(...path: string[]): Promise<PDFEmbeddedFont> {
  return new PDFEmbeddedFont(await readFile(join('fonts', ...path)));
}

describe('PDFEmbeddedFont', () => {
  describe('familyName', () => {
    it('returns the legacy family name when there is no typographic family name', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      expect(font.familyName).toBe('Gentium');
    });

    it('prefers the typographic family name over the legacy family name', async () => {
      // OpenSans-Light reports the legacy family "Open Sans Light" and the typographic
      // family "Open Sans"
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');

      expect(font.familyName).toBe('Open Sans');
    });
  });

  describe('weight', () => {
    it('returns the weight from the OS/2 table', async () => {
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');

      expect(font.weight).toBe(300);
    });
  });

  describe('style', () => {
    it('returns normal for an upright font', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      expect(font.style).toBe('normal');
    });

    it('returns italic for an italic font', async () => {
      const font = await loadFont('gentium', 'Gentium-Italic.ttf');

      expect(font.style).toBe('italic');
    });
  });

  describe('shapeText', () => {
    it('reports the hmtx width as advance of mark glyphs and compensates it', async () => {
      // In Gentium, the spacing mark U+1FBF (psili) has an hmtx width of 383 units, but the
      // shaper sets the advance of mark glyphs to zero
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      const [, mark] = font.shapeText('a\u1fbfb');

      expect(mark.advance).toBe(187); // 383 * 1000 / 2048, rounded like in `/W`
      expect(mark.advanceAdjust).toBe(-187);
    });

    it('does not add an advance adjustment for regular glyphs', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      const glyphs = font.shapeText('ab');

      expect(glyphs.map((g) => g.advanceAdjust)).toEqual([undefined, undefined]);
    });
  });

  describe('register', () => {
    it('uses the last advance width for glyphs beyond the hmtx metrics', async () => {
      // OpenSans-Light has 1140 glyphs but only 1139 entries in hMetrics, glyph 1139 shares
      // the last advance width of 463 units
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');
      font.acquireCid(1139, [0xe000]);

      const cidFont = registerAndFind(font, 'CIDFontType2');

      expect(write(cidFont.get('W')!)).toBe('[1 [226]]');
    });

    it('describes the font metrics in the font descriptor', async () => {
      const font = await loadFont('gentium', 'Gentium-Italic.ttf');

      const descriptor = registerAndFind(font, 'FontDescriptor', 'Type');

      expect(write(descriptor.get('Flags')!)).toBe('68'); // symbolic, italic
      expect(write(descriptor.get('ItalicAngle')!)).toBe('-8');
      expect(write(descriptor.get('CapHeight')!)).toBe('615');
      expect(write(descriptor.get('XHeight')!)).toBe('454');
    });
  });
});

function registerAndFind(font: PDFEmbeddedFont, name: string, key = 'Subtype'): PDFDict {
  const context = new PDFContext();
  font.register(context);
  for (const [, obj] of context.objects()) {
    if (obj instanceof PDFDict && (obj.get(key) as PDFName | undefined)?.name === name) {
      return obj;
    }
  }
  throw new Error(`No ${name} dict found`);
}
