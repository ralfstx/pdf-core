import { describe, expect, it } from 'vitest';

import { PDFString } from './pdf-string.ts';
import { write } from './test-utils.ts';

describe('PDFString', () => {
  describe('constructor', () => {
    it('throws for multi-byte sequence', () => {
      expect(() => PDFString.of('Foo😎bar')).toThrowError('PDFString cannot contain multi-byte characters');
    });
  });

  describe('of', () => {
    it('creates PDFString for string', () => {
      const str = PDFString.of('Foo');

      expect(str).toBeInstanceOf(PDFString);
      expect(str.string).toBe('Foo');
      expect(str.isHex).toBe(false);
    });

    it('throws for multi-byte characters', () => {
      expect(() => PDFString.of('日本')).toThrowError('PDFString cannot contain multi-byte characters');
    });
  });

  describe('hex', () => {
    it('creates hex PDFString for string', () => {
      const str = PDFString.hex('Foo');

      expect(str).toBeInstanceOf(PDFString);
      expect(str.string).toBe('Foo');
      expect(str.isHex).toBe(true);
    });

    it('throws for multi-byte characters', () => {
      expect(() => PDFString.hex('日本')).toThrowError('PDFString cannot contain multi-byte characters');
    });
  });

  describe('ofBytes', () => {
    it('creates hex PDFString from bytes', () => {
      const str = PDFString.ofBytes([0x46, 0x6f, 0x6f]);

      expect(str).toBeInstanceOf(PDFString);
      expect(str.string).toBe('Foo');
      expect(str.isHex).toBe(true);
    });

    it('handles binary data correctly', () => {
      const str = PDFString.ofBytes([0x00, 0xff, 0x80]);

      expect(str.string).toBe('\x00\xff\x80');
      expect(str.isHex).toBe(true);
    });

    it('handles empty array', () => {
      const str = PDFString.ofBytes([]);

      expect(str.string).toBe('');
      expect(str.isHex).toBe(true);
    });

    it('handles Uint8Array', () => {
      const str = PDFString.ofBytes(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(str).toBeInstanceOf(PDFString);
      expect(str.string).toBe('Foo');
      expect(str.isHex).toBe(true);
    });
  });

  describe('unicode', () => {
    it('creates unicode PDFString for string', () => {
      const str = PDFString.unicode('Foo');

      expect(str).toBeInstanceOf(PDFString);
      expect(str.string).toBe('\xFE\xFF\x00F\x00o\x00o');
      expect(str.isHex).toBe(true);
    });

    it('encodes empty string without BOM', () => {
      expect(PDFString.unicode('').string).toBe('');
    });

    it('encodes ASCII text as UTF-16BE with BOM', () => {
      const str = PDFString.unicode('Hi');
      expect(str.string).toBe('\xFE\xFF\x00H\x00i');
    });

    it('encodes Unicode text with BOM', () => {
      const str = PDFString.unicode('日本');
      expect(str.string).toBe('\xFE\xFF\x65\xE5\x67\x2C');
    });

    it('encodes emoji (surrogate pairs) as UTF-16BE', () => {
      const str = PDFString.unicode('😎');
      expect(str.string).toBe('\xFE\xFF\xD8\x3D\xDE\x0E');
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
      expect(write(PDFString.hex('Foo'))).toBe('<466F6F>');
    });
  });

  it('exposes properties string and isHex', () => {
    expect(PDFString.of('Foo').string).toBe('Foo');
    expect(PDFString.of('Foo').isHex).toBe(false);
    expect(PDFString.hex('Foo').string).toBe('Foo');
    expect(PDFString.hex('Foo').isHex).toBe(true);
  });
});
