import { beforeEach, describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFRef } from './PDFRef.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFRef', () => {
  describe('constructor', () => {
    it('creates ref with object and generation number', () => {
      const ref = new PDFRef(1, 2);

      expect(ref.obj).toEqual(1);
      expect(ref.gen).toEqual(2);
    });

    it('creates ref with object number', () => {
      const ref = new PDFRef(1);

      expect(ref.obj).toEqual(1);
      expect(ref.gen).toEqual(0);
    });
  });

  describe('write', () => {
    let writer: PDFWriter;
    beforeEach(() => {
      writer = new PDFWriter();
    });

    it('writes empty ref', () => {
      const ref = new PDFRef(1, 2);

      ref.write(writer);

      expect(str(writer.getBytes())).toBe('1 2 R');
    });
  });

  describe('toString', () => {
    it('returns string representation', () => {
      expect(new PDFRef(1, 2).toString()).toBe('1 2 R');
    });
  });
});
