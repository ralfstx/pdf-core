import { describe, expect, it } from 'vitest';

import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

class TestObject extends PDFObject {
  write(writer: PDFWriter): void {
    writer.appendString('test');
  }
}

describe('PDFObject', () => {
  describe('toString', () => {
    it('calls write()', () => {
      const string = new TestObject().toString();

      expect(string).toBe('test');
    });
  });
});
