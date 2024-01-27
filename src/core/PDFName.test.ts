import { beforeEach, describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFName } from './PDFName.js';
import { PDFWriter } from './PDFWriter.js';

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
    let writer: PDFWriter;

    beforeEach(() => {
      writer = new PDFWriter();
    });

    it('supports the empty string, which is a valid PDF name', () => {
      PDFName.of('').write(writer);

      expect(str(writer.getBytes())).toBe('/');
    });

    it('supports regular characters', () => {
      PDFName.of('Foo').write(writer);

      expect(str(writer.getBytes())).toBe('/Foo');
    });

    it('escapes whitespace character', () => {
      PDFName.of('Foo bar').write(writer);

      expect(str(writer.getBytes())).toBe('/Foo#20bar');
    });

    it('escapes control character', () => {
      PDFName.of('Foo\tbar').write(writer);

      expect(str(writer.getBytes())).toBe('/Foo#09bar');
    });

    it('escapes hash character', () => {
      PDFName.of('Foo#bar').write(writer);

      expect(str(writer.getBytes())).toBe('/Foo#23bar');
    });
  });
});
