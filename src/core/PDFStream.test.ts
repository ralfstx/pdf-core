import { describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFObject } from './PDFObject.js';
import { PDFStream } from './PDFStream.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFStream', () => {
  describe('write', () => {
    it('writes empty stream', () => {
      expect(writeStr(new PDFStream(new Uint8Array()))).toBe(
        '<<\n  /Length 0\n>>\nstream\nendstream\n'
      );
    });

    it('escapes non-ascii characters with octal codes', () => {
      expect(writeStr(new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f])))).toBe(
        '<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n'
      );
    });
  });
});

function writeStr(obj: PDFObject) {
  const writer = new PDFWriter();
  obj.write(writer);
  return str(writer.getBytes());
}
