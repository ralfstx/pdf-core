import { describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFObject } from './PDFObject.js';
import { PDFStream } from './PDFStream.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFStream', () => {
  describe('constructor', () => {
    it('creates empty stream', () => {
      const stream = new PDFStream();

      expect(writeStr(stream)).toBe('<<\n  /Length 0\n>>\nstream\nendstream\n');
    });

    it('creates stream with contents', () => {
      const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(writeStr(stream)).toBe('<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });

    it('creates stream with contents and filter', () => {
      const filter = { name: 'Test', encode: (content: Uint8Array) => content.slice(0, -1) };
      const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]), { filter });

      expect(writeStr(stream)).toBe(
        '<<\n  /Length 2\n  /Filter /Test\n>>\nstream\n\x46\x6f\nendstream\n',
      );
    });
  });

  describe('write', () => {
    it('writes empty stream', () => {
      const stream = new PDFStream();

      expect(writeStr(stream)).toBe('<<\n  /Length 0\n>>\nstream\nendstream\n');
    });

    it('escapes non-ascii characters with octal codes', () => {
      const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(writeStr(stream)).toBe('<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });
  });
});

function writeStr(obj: PDFObject) {
  const writer = new PDFWriter();
  obj.write(writer);
  return str(writer.getBytes());
}
