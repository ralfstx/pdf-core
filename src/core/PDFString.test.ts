import { describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFObject } from './PDFObject.js';
import { PDFString } from './PDFString.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFString', () => {
  describe('constructor', () => {
    it('throws for multi-byte sequence', () => {
      expect(() => PDFString.of('Foo😎bar')).toThrowError(
        'PDFString cannot contain multi-byte characters',
      );
    });
  });

  describe('write', () => {
    it('writes the empty string', () => {
      expect(writeStr(PDFString.of(''))).toBe('()');
    });

    it('writes string with regular characters', () => {
      expect(writeStr(PDFString.of('Foo'))).toBe('(Foo)');
    });

    it('writes string with whitespace character', () => {
      expect(writeStr(PDFString.of('Foo bar'))).toBe('(Foo bar)');
    });

    it('escapes backslash', () => {
      expect(writeStr(PDFString.of('Foo\\bar'))).toBe('(Foo\\\\bar)');
    });

    it('escapes LF, CR, TAB, BACKSPACE, and FF\n', () => {
      expect(writeStr(PDFString.of('Foo\nbar'))).toBe('(Foo\\nbar)');
      expect(writeStr(PDFString.of('Foo\rbar'))).toBe('(Foo\\rbar)');
      expect(writeStr(PDFString.of('Foo\tbar'))).toBe('(Foo\\tbar)');
      expect(writeStr(PDFString.of('Foo\bbar'))).toBe('(Foo\\bbar)');
      expect(writeStr(PDFString.of('Foo\fbar'))).toBe('(Foo\\fbar)');
    });

    it('escapes parens', () => {
      expect(writeStr(PDFString.of('Foo()bar'))).toBe('(Foo\\(\\)bar)');
    });

    it('escapes non-ascii characters with octal codes', () => {
      expect(writeStr(PDFString.of('Fööbär'))).toBe('(F\\366\\366b\\344r)');
    });
  });
});

function writeStr(obj: PDFObject) {
  const writer = new PDFWriter();
  obj.write(writer);
  return str(writer.getBytes());
}
