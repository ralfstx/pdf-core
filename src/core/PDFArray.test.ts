import { describe, expect, it } from 'vitest';

import { PDFArray } from './PDFArray.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFString } from './PDFString.ts';
import { write } from './test-utils.ts';

describe('PDFArray', () => {
  describe('constructor', () => {
    it('creates empty instance', () => {
      const array = new PDFArray();

      expect(write(array)).toBe('[]');
    });

    it('creates instance from PDFObject[]', () => {
      const array = new PDFArray([PDFName.of('Foo'), PDFNumber.of(23), PDFString.of('Bar')]);

      expect(write(array)).toBe('[/Foo 23 (Bar)]');
    });
  });

  describe('of', () => {
    it('creates an empty array', () => {
      expect(PDFArray.of([]).toString()).toBe('[]');
    });

    it('accepts string, number and boolean elements', () => {
      expect(PDFArray.of(['Foo', 23, true, PDFString.of('Bar')]).toString()).toBe(
        '[/Foo 23 true (Bar)]',
      );
    });
  });

  describe('push', () => {
    it('does not change array when called without arguments', () => {
      const array = new PDFArray();

      array.push();

      expect(array.toString()).toBe('[]');
    });

    it('adds single elements to the end of the array', () => {
      const array = new PDFArray();

      array.push('Foo');
      array.push(23);
      array.push(true);
      array.push(PDFString.of('Bar'));

      expect(array.toString()).toBe('[/Foo 23 true (Bar)]');
    });

    it('adds multiple elements to the end of the array', () => {
      const array = PDFArray.of(['Foo', 23]);

      array.push(true, PDFString.of('Bar'));

      expect(array.toString()).toBe('[/Foo 23 true (Bar)]');
    });
  });

  describe('size', () => {
    it('returns the number of elements', () => {
      expect(new PDFArray().size()).toBe(0);
      expect(PDFArray.of(['Foo', 23, PDFString.of('Bar')]).size()).toBe(3);
    });
  });

  describe('write', () => {
    it('writes empty array', () => {
      const array = new PDFArray();

      expect(write(array)).toBe('[]');
    });

    it('writes array with entries', () => {
      const array = PDFArray.of([PDFName.of('Foo'), PDFNumber.of(23), PDFString.of('Bar')]);

      expect(write(array)).toBe('[/Foo 23 (Bar)]');
    });

    it('inserts line breaks for long arrays', () => {
      const array = PDFArray.of(Array.from({ length: 12 }, (_, i) => PDFName.of('Test-' + i)));

      expect(write(array)).toBe(
        '[/Test-0 /Test-1 /Test-2 /Test-3 /Test-4 /Test-5 /Test-6 /Test-7 /Test-8 /Test-9\n' +
          ' /Test-10 /Test-11]',
      );
    });
  });

  it('exposes immutable elements property', () => {
    expect(Object.getOwnPropertyDescriptors(PDFArray.of(['Foo']))).toEqual({
      elements: {
        value: [PDFName.of('Foo')],
        writable: false,
        enumerable: true,
        configurable: false,
      },
    });
  });
});
