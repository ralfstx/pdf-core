import { beforeEach, describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFArray } from './PDFArray.js';
import { PDFDict } from './PDFDict.js';
import { PDFNumber } from './PDFNumber.js';
import { PDFObject } from './PDFObject.js';
import { PDFString } from './PDFString.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFDict', () => {
  describe('constructor', () => {
    it('creates dict from Map', () => {
      const map = new Map<string, PDFObject>();
      map.set('Foo', PDFString.of('Bar'));
      map.set('Bar', PDFNumber.of(42));
      const dict = new PDFDict(map);

      expect(dict.get('Foo')).toEqual(PDFString.of('Bar'));
      expect(dict.get('Bar')).toEqual(PDFNumber.of(42));
    });

    it('throws for creates dict from plain object', () => {
      const map = new Map<string, PDFObject>();
      map.set('👽', PDFNumber.of(23));

      expect(() => new PDFDict(map)).toThrow('multi-byte character');
    });
  });

  describe('of', () => {
    it('creates dict from plain object', () => {
      const dict = PDFDict.of({ Foo: PDFString.of('Bar'), Bar: PDFNumber.of(42) });

      expect(dict.toString()).toBe('<<\n  /Foo (Bar)\n  /Bar 42\n>>\n');
    });
  });

  describe('set', () => {
    it('throws for invalid name', () => {
      const dict = new PDFDict();

      expect(() => dict.set('👽', PDFNumber.of(23))).toThrow('multi-byte character');
    });

    it('sets entry', () => {
      const dict = new PDFDict();
      const value = PDFString.of('Bar');

      dict.set('Foo', value);

      expect(dict.toString()).toBe('<<\n  /Foo (Bar)\n>>\n');
    });

    it('overwrites entry', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFString.of('Bar'));

      dict.set('Foo', PDFNumber.of(42));

      expect(dict.toString()).toBe('<<\n  /Foo 42\n>>\n');
    });
  });

  describe('get', () => {
    it('throws for invalid name', () => {
      const dict = new PDFDict();

      expect(() => dict.get('👽')).toThrow('multi-byte character');
    });

    it('returns undefined for missing entry', () => {
      const dict = new PDFDict();

      expect(dict.get('Foo')).toBeUndefined();
    });

    it('returns entry', () => {
      const dict = new PDFDict();

      dict.set('Foo', PDFString.of('Bar'));

      expect(dict.get('Foo')).toEqual(PDFString.of('Bar'));
    });
  });

  describe('update', () => {
    it('throws for invalid name', () => {
      const dict = new PDFDict();

      expect(() => dict.update('👽', () => PDFNumber.of(23))).toThrow('multi-byte character');
    });

    it('sets entry if missing', () => {
      const dict = new PDFDict();

      dict.update('Foo', () => PDFNumber.of(23));

      expect(dict.toString()).toBe('<<\n  /Foo 23\n>>\n');
    });

    it('updates entry', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFNumber.of(23));

      dict.update('Foo', () => PDFNumber.of(42));

      expect(dict.toString()).toBe('<<\n  /Foo 42\n>>\n');
    });

    it('keeps entry if not replaced', () => {
      const dict = new PDFDict();
      const original = PDFArray.of([23]);
      dict.set('Foo', original);

      dict.update('Foo', (prev) => {
        (prev as PDFArray).push(42);
        return prev as PDFArray;
      });

      expect(dict.get('Foo')).toBe(original);
      expect(dict.toString()).toBe('<<\n  /Foo [23 42]\n>>\n');
    });
  });

  describe('size', () => {
    it('returns number of entries', () => {
      expect(new PDFDict().size()).toBe(0);
      expect(PDFDict.of({ Foo: PDFString.of('Bar'), Bar: PDFNumber.of(23) }).size()).toBe(2);
    });
  });

  describe('write', () => {
    let writer: PDFWriter;
    beforeEach(() => {
      writer = new PDFWriter();
    });

    it('writes empty dict', () => {
      const dict = new PDFDict();

      dict.write(writer);

      expect(str(writer.getBytes())).toBe('<<\n>>\n');
    });

    it('writes dict with entries', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFString.of('Bar'));
      dict.set('Bar', PDFNumber.of(42));

      dict.write(writer);

      expect(str(writer.getBytes())).toBe('<<\n  /Foo (Bar)\n  /Bar 42\n>>\n');
    });

    it('writes nested dict', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFDict.of({ Bar: PDFString.of('Baz') }));

      dict.write(writer);

      expect(str(writer.getBytes())).toBe('<<\n  /Foo <<\n    /Bar (Baz)\n  >>\n>>\n');
    });
  });

  describe('toString', () => {
    it('returns string representation', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFString.of('Bar'));
      dict.set('Bar', PDFNumber.of(42));

      expect(dict.toString()).toBe('<<\n  /Foo (Bar)\n  /Bar 42\n>>\n');
    });
  });
});
