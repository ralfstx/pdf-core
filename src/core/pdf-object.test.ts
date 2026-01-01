import { describe, expect, it } from 'vitest';

import { PDFObject } from './pdf-object.ts';
import type { PDFWriter } from './pdf-writer.ts';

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
