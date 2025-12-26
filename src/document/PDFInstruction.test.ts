import { describe, expect, it } from 'vitest';

import { PDFBool } from '../core/PDFBool.ts';
import { PDFName } from '../core/PDFName.ts';
import { PDFNumber } from '../core/PDFNumber.ts';
import { PDFString } from '../core/PDFString.ts';
import { PDFInstruction } from './PDFInstruction.ts';

describe('PDFInstruction', () => {
  describe('constructor', () => {
    it('sets operand', () => {
      const op = new PDFInstruction('BT');

      expect(op.operator).toBe('BT');
      expect(op.operands).toEqual([]);
    });

    it('sets operators of different types', () => {
      const op = new PDFInstruction('Tj', PDFString.of('Hello'), 'World', 23, true);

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
      expect(new PDFInstruction('BT').toString()).toBe('BT');
      expect(new PDFInstruction('Tj', PDFString.of('Foo Bar')).toString()).toBe('(Foo Bar) Tj');
    });
  });
});
