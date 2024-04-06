import { describe, expect, it } from 'vitest';

import { PDFString } from './PDFString.ts';
import { write } from './test-utils.ts';

describe('PDFString', () => {
  describe('constructor', () => {
    it('throws for multi-byte sequence', () => {
      expect(() => PDFString.of('Foo😎bar')).toThrowError(
        'PDFString cannot contain multi-byte characters',
      );
    });
  });

  describe('write literal', () => {
    it('writes the empty string', () => {
      expect(write(PDFString.of(''))).toBe('()');
    });

    it('writes string with regular characters', () => {
      expect(write(PDFString.of('Foo'))).toBe('(Foo)');
    });

    it('writes string with whitespace character', () => {
      expect(write(PDFString.of('Foo bar'))).toBe('(Foo bar)');
    });

    it('escapes backslash', () => {
      expect(write(PDFString.of('Foo\\bar'))).toBe('(Foo\\\\bar)');
    });

    it('escapes LF, CR, TAB, BACKSPACE, and FF\n', () => {
      expect(write(PDFString.of('Foo\nbar'))).toBe('(Foo\\nbar)');
      expect(write(PDFString.of('Foo\rbar'))).toBe('(Foo\\rbar)');
      expect(write(PDFString.of('Foo\tbar'))).toBe('(Foo\\tbar)');
      expect(write(PDFString.of('Foo\bbar'))).toBe('(Foo\\bbar)');
      expect(write(PDFString.of('Foo\fbar'))).toBe('(Foo\\fbar)');
    });

    it('escapes parens', () => {
      expect(write(PDFString.of('Foo()bar'))).toBe('(Foo\\(\\)bar)');
    });

    it('escapes non-ascii characters with octal codes', () => {
      expect(write(PDFString.of('Fööbär'))).toBe('(F\\366\\366b\\344r)');
    });
  });

  describe('write hex', () => {
    it('writes the empty string', () => {
      expect(write(PDFString.hex(''))).toBe('<>');
    });

    it('writes string with regular characters', () => {
      expect(write(PDFString.hex('Foo'))).toBe('<466P6P>');
    });
  });

  it('exposes immutable properties string and isHex', () => {
    expect(Object.getOwnPropertyDescriptors(PDFString.of('Foo'))).toEqual({
      string: {
        value: 'Foo',
        writable: false,
        enumerable: true,
        configurable: false,
      },
      isHex: {
        value: false,
        writable: false,
        enumerable: true,
        configurable: false,
      },
    });
  });
});
