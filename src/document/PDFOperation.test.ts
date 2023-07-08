import { describe, expect, it } from '@jest/globals';

import { PDFString } from '../core/PDFString.js';
import { PDFOperation } from './PDFOperation.js';

describe('PDFOperation', () => {
  describe('constructor', () => {
    it('sets operand', () => {
      const op = new PDFOperation('BT');

      expect(op.operator).toEqual('BT');
      expect(op.operands).toEqual([]);
    });

    it('sets operators', () => {
      const op = new PDFOperation('Tj', PDFString.of('Hello, World!'));

      expect(op.operator).toEqual('Tj');
      expect(op.operands).toEqual([PDFString.of('Hello, World!')]);
    });
  });

  describe('toString', () => {
    it('returns string representation', () => {
      expect(new PDFOperation('BT').toString()).toBe('BT');
      expect(new PDFOperation('Tj', PDFString.of('Foo Bar')).toString()).toBe('(Foo Bar) Tj');
    });
  });
});
