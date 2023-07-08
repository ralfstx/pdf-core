import { beforeEach, describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFArray } from './PDFArray.js';
import { PDFName } from './PDFName.js';
import { PDFNumber } from './PDFNumber.js';
import { PDFString } from './PDFString.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFArray', () => {
  describe('constructor', () => {
    it('creates a safe copy', () => {
      const elements = [PDFNumber.of(23)];
      const array = new PDFArray(elements);

      elements.push(PDFNumber.of(42));

      expect(array.toString()).toBe('[23]');
    });
  });

  describe('of', () => {
    it('creates an empty array', () => {
      expect(PDFArray.of([]).toString()).toEqual('[]');
    });

    it('accepts string and number elements', () => {
      expect(PDFArray.of(['Foo', 23, PDFString.of('Bar')]).toString()).toEqual('[/Foo 23 (Bar)]');
    });
  });

  describe('push', () => {
    it('adds elements to the end of the array', () => {
      const array = new PDFArray();

      array.push('Foo');
      array.push(23);
      array.push(PDFString.of('Bar'));

      expect(array.toString()).toEqual('[/Foo 23 (Bar)]');
    });
  });

  describe('size', () => {
    it('returns the number of elements', () => {
      expect(new PDFArray().size()).toEqual(0);
      expect(PDFArray.of(['Foo', 23, PDFString.of('Bar')]).size()).toEqual(3);
    });
  });

  describe('write', () => {
    let writer: PDFWriter;

    beforeEach(() => {
      writer = new PDFWriter();
    });

    it('writes empty array', () => {
      const array = new PDFArray();

      array.write(writer);

      expect(str(writer.getBytes())).toEqual('[]');
    });

    it('writes array with entries', () => {
      const array = new PDFArray([PDFName.of('Foo'), PDFNumber.of(23), PDFString.of('Bar')]);

      array.write(writer);

      expect(str(writer.getBytes())).toEqual('[/Foo 23 (Bar)]');
    });
  });

  describe('toString', () => {
    it('returns string for empty array', () => {
      expect(new PDFArray().toString()).toEqual('[]');
    });

    it('returns string for array with entries', () => {
      const array = new PDFArray([PDFName.of('Foo'), PDFNumber.of(23), PDFString.of('Bar')]);

      expect(array.toString()).toEqual('[/Foo 23 (Bar)]');
    });
  });
});
