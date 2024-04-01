import { describe, expect, it } from 'vitest';

import { PDFArray } from './PDFArray.ts';
import { PDFDict } from './PDFDict.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFObject } from './PDFObject.ts';
import { PDFString } from './PDFString.ts';
import { write } from './test-utils.ts';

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

      dict.set('Name', 'Foo');
      dict.set('Number', 23);
      dict.set('Boolean', true);
      dict.set('String', PDFString.of('Bar'));

      expect(dict.toString()).toBe(
        '<<\n' +
          '  /Name /Foo\n' +
          '  /Number 23\n' +
          '  /Boolean true\n' +
          '  /String (Bar)\n' +
          '>>\n',
      );
    });

    it('overwrites entry', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFString.of('Bar'));

      dict.set('Foo', PDFNumber.of(42));

      expect(dict.toString()).toBe('<<\n  /Foo 42\n>>\n');
    });

    it('throws for invalid characters in key', () => {
      const dict = new PDFDict();

      expect(() => dict.set('👽', PDFNumber.of(23))).toThrow('multi-byte character');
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
    it('writes empty dict', () => {
      const dict = new PDFDict();

      expect(write(dict)).toBe('<<\n>>\n');
    });

    it('writes dict with entries', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFString.of('Bar'));
      dict.set('Bar', PDFNumber.of(42));

      expect(write(dict)).toBe('<<\n  /Foo (Bar)\n  /Bar 42\n>>\n');
    });

    it('writes nested dict', () => {
      const dict = new PDFDict();
      dict.set('Foo', PDFDict.of({ Bar: PDFString.of('Baz') }));

      expect(write(dict)).toBe('<<\n  /Foo <<\n    /Bar (Baz)\n  >>\n>>\n');
    });
  });
});
