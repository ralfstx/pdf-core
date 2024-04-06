import { PDFBool } from 'src/core/PDFBool.ts';
import { PDFName } from 'src/core/PDFName.ts';
import { PDFNumber } from 'src/core/PDFNumber.ts';
import { PDFString } from 'src/core/PDFString.ts';
import { describe, expect, it } from 'vitest';

import { PDFOperation } from './PDFOperation.ts';

describe('PDFOperation', () => {
  describe('constructor', () => {
    it('sets operand', () => {
      const op = new PDFOperation('BT');

      expect(op.operator).toBe('BT');
      expect(op.operands).toEqual([]);
    });

    it('sets operators of different types', () => {
      const op = new PDFOperation('Tj', PDFString.of('Hello'), 'World', 23, true);

      expect(op.operator).toBe('Tj');
      expect(op.operands).toEqual([
        PDFString.of('Hello'),
        PDFName.of('World'),
        PDFNumber.of(23),
        PDFBool.True,
      ]);
    });
  });

  describe('toString', () => {
    it('returns string representation', () => {
      expect(new PDFOperation('BT').toString()).toBe('BT');
      expect(new PDFOperation('Tj', PDFString.of('Foo Bar')).toString()).toBe('(Foo Bar) Tj');
    });
  });
});
