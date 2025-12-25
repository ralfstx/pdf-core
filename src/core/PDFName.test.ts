import { describe, expect, it } from 'vitest';

import { PDFName } from './PDFName.ts';
import { write } from './test-utils.ts';

describe('PDFName', () => {
  describe('constructor', () => {
    it('throws for NUL byte', () => {
      expect(() => new PDFName('Foo\u0000bar')).toThrowError('PDFName cannot contain null bytes');
    });

    it('throws for multi-byte sequence', () => {
      expect(() => new PDFName('Foo😎bar')).toThrowError(
        'PDFName cannot contain multi-byte characters',
      );
    });
  });

  describe('of', () => {
    it('creates PDFName for string', () => {
      const name = PDFName.of('Foo');

      expect(name).toBeInstanceOf(PDFName);
      expect(name.toString()).toBe('/Foo');
    });

    it('returns given PDFName', () => {
      const orig = PDFName.of('Foo');

      const name = PDFName.of(orig);

      expect(name).toBe(orig);
    });
  });

  describe('write', () => {
    it('supports the empty string, which is a valid PDF name', () => {
      const name = PDFName.of('');

      expect(write(name)).toBe('/');
    });

    it('supports regular characters', () => {
      const name = PDFName.of('Foo');

      expect(write(name)).toBe('/Foo');
    });

    it('escapes whitespace character', () => {
      const name = PDFName.of('Foo bar');

      expect(write(name)).toBe('/Foo#20bar');
    });

    it('escapes control character', () => {
      const name = PDFName.of('Foo\tbar');

      expect(write(name)).toBe('/Foo#09bar');
    });

    it('escapes hash character', () => {
      const name = PDFName.of('Foo#bar');

      expect(write(name)).toBe('/Foo#23bar');
    });

    it('escapes high-byte characters with correct hex digits A-F', () => {
      const name = PDFName.of('Foo\xAB\xCD\xEF');

      expect(write(name)).toBe('/Foo#AB#CD#EF');
    });
  });

  it('exposes immutable name property', () => {
    expect(Object.getOwnPropertyDescriptors(PDFName.of('Foo'))).toEqual({
      name: {
        value: 'Foo',
        writable: false,
        enumerable: true,
        configurable: false,
      },
    });
  });
});
