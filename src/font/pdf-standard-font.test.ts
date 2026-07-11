import { describe, expect, it } from 'vitest';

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
});
