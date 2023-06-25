import { beforeEach, describe, expect, it } from '@jest/globals';

import { str } from '../util.js';
import { PDFNumber } from './PDFNumber.js';
import { PDFWriter } from './PDFWriter.js';

describe('PDFNumber', () => {
  describe('constructor', () => {
    it('accepts integer numbers', () => {
      expect(new PDFNumber(0).toString()).toBe('0');
      expect(new PDFNumber(-1).toString()).toBe('-1');
      expect(new PDFNumber(23).toString()).toBe('23');
      expect(new PDFNumber(2_147_483_647).toString()).toBe('2147483647');
      expect(new PDFNumber(-2_147_483_648).toString()).toBe('-2147483648');
    });

    it('accepts real number', () => {
      expect(new PDFNumber(3.14).toString()).toBe('3.14');
      expect(new PDFNumber(-0.00001).toString()).toBe('-0.00001');
    });

    it('throws for invalid numbers', () => {
      expect(() => new PDFNumber(NaN)).toThrowError('PDFNumber must be a finite number');
      expect(() => new PDFNumber(Infinity)).toThrowError('PDFNumber must be a finite number');
      expect(() => new PDFNumber(-Infinity)).toThrowError('PDFNumber must be a finite number');
    });

    it('throws for numbers that are considered out of range', () => {
      expect(() => new PDFNumber(2_147_483_647 + 1)).toThrowError('PDFNumber out of range');
      expect(() => new PDFNumber(-2_147_483_648 - 1)).toThrowError('PDFNumber out of range');
    });
  });

  describe('write', () => {
    let writer: PDFWriter;

    beforeEach(() => {
      writer = new PDFWriter();
    });

    it('writes zero', () => {
      new PDFNumber(0).write(writer);

      expect(str(writer.getBytes())).toBe('0');
    });

    it('writes integer numbers', () => {
      new PDFNumber(23).write(writer);

      expect(str(writer.getBytes())).toBe('23');
    });

    it('writes negative numbers', () => {
      new PDFNumber(-3.14).write(writer);

      expect(str(writer.getBytes())).toBe('-3.14');
    });

    it('maintains up to 7 decimal digits', () => {
      new PDFNumber(0.0000001).write(writer);

      expect(str(writer.getBytes())).toBe('0.0000001');
    });

    it('removes excess decimal digits and removes trailing zeros', () => {
      new PDFNumber(0.00000001).write(writer);

      expect(str(writer.getBytes())).toBe('0');
    });
  });

  describe('toString', () => {
    it('returns string representation', () => {
      expect(new PDFNumber(3.14).toString()).toBe('3.14');
    });
  });
});
