import { describe, expect, it } from 'vitest';

import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFContext } from '../document/pdf-context.ts';
import { PDFStandardFont } from './pdf-standard-font.ts';

describe('PDFStandardFont', () => {
  describe('metrics', () => {
    it('exposes vertical metrics from the AFM data', () => {
      const font = new PDFStandardFont('Helvetica');
      expect(font.ascent).toBe(718);
      expect(font.descent).toBe(-207);
      expect(font.capHeight).toBe(718);
      expect(font.lineGap).toBe(0);
    });

    it('exposes distinct cap height for other fonts', () => {
      const font = new PDFStandardFont('Courier');
      expect(font.capHeight).toBe(562);
    });
  });

  describe('shapeText', () => {
    const shape = (text: string, font = new PDFStandardFont('Helvetica')) =>
      font.shapeText(text).map((glyph) => [glyph.glyphId, glyph.advance]);

    it('uses WinAnsi codes and widths', () => {
      expect(shape("A'`")).toEqual([
        [0x41, 667],
        [0x27, 191],
        [0x60, 333],
      ]);
      expect(shape('äß\u00a0')).toEqual([
        [0xe4, 556],
        [0xdf, 611],
        [0xa0, 278],
      ]);
    });

    it('maps characters that have a different code in WinAnsi', () => {
      expect(shape('€–’Ÿ')).toEqual([
        [0x80, 556],
        [0x96, 556],
        [0x92, 222],
        [0x9f, 667],
      ]);
    });

    it('composes characters with combining marks', () => {
      expect(shape('a\u0308')).toEqual([[0xe4, 556]]);
    });

    it('replaces characters outside of WinAnsi with question marks', () => {
      const glyphs = new PDFStandardFont('Helvetica').shapeText('Ł\u0080😀');

      expect(glyphs).toEqual([
        { glyphId: 0x3f, codePoints: [0x141], advance: 556 },
        { glyphId: 0x3f, codePoints: [0x80], advance: 556 },
        { glyphId: 0x3f, codePoints: [0x1f600], advance: 556 },
      ]);
    });

    it('uses built-in codes for symbolic fonts', () => {
      expect(shape('a\u00a5', new PDFStandardFont('Symbol'))).toEqual([
        [0x61, 631],
        [0xa5, 713],
      ]);
    });
  });

  describe('register', () => {
    const register = (font: PDFStandardFont) => {
      const context = new PDFContext();
      return context.getObject(font.register(context)) as PDFDict;
    };

    it('sets WinAnsiEncoding', () => {
      expect(register(new PDFStandardFont('Helvetica')).get('Encoding')).toEqual(PDFName.of('WinAnsiEncoding'));
    });

    it('does not set an encoding for symbolic fonts', () => {
      expect(register(new PDFStandardFont('Symbol')).get('Encoding')).toBeUndefined();
      expect(register(new PDFStandardFont('ZapfDingbats')).get('Encoding')).toBeUndefined();
    });
  });
});
