import { describe, expect, it } from 'vitest';

import { PDFNumber } from './PDFNumber.ts';
import { write } from './test-utils.ts';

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
    it('writes zero', () => {
      const number = new PDFNumber(0);

      expect(write(number)).toBe('0');
    });

    it('writes integer numbers', () => {
      const number = new PDFNumber(23);

      expect(write(number)).toBe('23');
    });

    it('writes negative numbers', () => {
      const number = new PDFNumber(-3.14);

      expect(write(number)).toBe('-3.14');
    });

    it('maintains up to 7 decimal digits', () => {
      const number = new PDFNumber(0.0000001);

      expect(write(number)).toBe('0.0000001');
    });

    it('removes trailing zeros after decimal point', () => {
      const number = new PDFNumber(3.14000001);

      expect(write(number)).toBe('3.14');
    });

    it('removes decimal point an trailing zeros', () => {
      const number = new PDFNumber(0.00000001);

      expect(write(number)).toBe('0');
    });
  });

  it('exposes immutable number property', () => {
    expect(Object.getOwnPropertyDescriptors(PDFNumber.of(3.14))).toEqual({
      number: {
        value: 3.14,
        writable: false,
        enumerable: true,
        configurable: false,
      },
    });
  });
});
