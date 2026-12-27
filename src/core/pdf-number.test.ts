import { describe, expect, it } from 'vitest';

import { PDFNumber } from './pdf-number.ts';
import { write } from './test-utils.ts';

describe('PDFNumber', () => {
  describe('of', () => {
    it('accepts integer numbers', () => {
      expect(PDFNumber.of(0).toString()).toBe('0');
      expect(PDFNumber.of(-1).toString()).toBe('-1');
      expect(PDFNumber.of(23).toString()).toBe('23');
      expect(PDFNumber.of(2_147_483_647).toString()).toBe('2147483647');
      expect(PDFNumber.of(-2_147_483_648).toString()).toBe('-2147483648');
    });

    it('accepts real number', () => {
      expect(PDFNumber.of(3.14).toString()).toBe('3.14');
      expect(PDFNumber.of(-0.00001).toString()).toBe('-0.00001');
    });

    it('throws for invalid numbers', () => {
      expect(() => PDFNumber.of(NaN)).toThrowError('PDFNumber must be a finite number');
      expect(() => PDFNumber.of(Infinity)).toThrowError('PDFNumber must be a finite number');
      expect(() => PDFNumber.of(-Infinity)).toThrowError('PDFNumber must be a finite number');
    });

    it('throws for numbers that are considered out of range', () => {
      expect(() => PDFNumber.of(2_147_483_647 + 1)).toThrowError('PDFNumber out of range');
      expect(() => PDFNumber.of(-2_147_483_648 - 1)).toThrowError('PDFNumber out of range');
    });
  });

  describe('write', () => {
    it('writes zero', () => {
      const number = PDFNumber.of(0);

      expect(write(number)).toBe('0');
    });

    it('writes integer numbers', () => {
      const number = PDFNumber.of(23);

      expect(write(number)).toBe('23');
    });

    it('writes negative numbers', () => {
      const number = PDFNumber.of(-3.14);

      expect(write(number)).toBe('-3.14');
    });

    it('keeps short numbers as-is', () => {
      expect(write(PDFNumber.of(0.123456789))).toBe('0.123456789');
    });

    it('converts exponential notation to fixed decimal', () => {
      expect(write(PDFNumber.of(0.0000001))).toBe('0.0000001');
      expect(write(PDFNumber.of(0.00000001))).toBe('0.00000001');
      expect(write(PDFNumber.of(-0.00000001))).toBe('-0.00000001');
    });

    it('limits precision for long numbers', () => {
      expect(write(PDFNumber.of(1 / 3))).toBe('0.33333333');
      expect(write(PDFNumber.of(Math.PI))).toBe('3.1415927');
    });

    it('keeps trailing zeros of the integer part', () => {
      expect(write(PDFNumber.of(10000000.12345))).toBe('10000000');
      expect(write(PDFNumber.of(-12345670.1234))).toBe('-12345670');
      expect(write(PDFNumber.of(9999999.999999))).toBe('10000000');
    });

    it('removes trailing zeros from limited numbers', () => {
      // 10.00000000001 becomes 10 after toPrecision(8) and trailing zero removal
      expect(write(PDFNumber.of(10.00000000001))).toBe('10');
    });
  });

  it('exposes number property', () => {
    expect(PDFNumber.of(3.14).number).toBe(3.14);
  });
});
