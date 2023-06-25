import { beforeEach, describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFBool } from './PDFBool.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFBool', () => {
  describe('write', () => {
    let writer: PDFWriter;

    beforeEach(() => {
      writer = new PDFWriter();
    });

    it('writes true', () => {
      PDFBool.True.write(writer);

      expect(str(writer.getBytes())).toBe('true');
    });

    it('writes false', () => {
      PDFBool.False.write(writer);

      expect(str(writer.getBytes())).toBe('false');
    });
  });

  describe('of', () => {
    it('returns same instances', () => {
      expect(PDFBool.of(true)).toBe(PDFBool.of(true));
      expect(PDFBool.of(true)).toBe(PDFBool.True);
      expect(PDFBool.of(false)).toBe(PDFBool.of(false));
      expect(PDFBool.of(false)).toBe(PDFBool.False);
    });
  });

  describe('toString', () => {
    it('returns string representation', () => {
      expect(PDFBool.True.toString()).toBe('true');
      expect(PDFBool.False.toString()).toBe('false');
    });
  });
});
