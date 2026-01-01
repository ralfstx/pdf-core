import { describe, expect, it } from 'vitest';

import { PDFRef } from './pdf-ref.ts';
import { write } from './test-utils.ts';

describe('PDFRef', () => {
  describe('of', () => {
    it('throws for invalid object number', () => {
      expect(() => PDFRef.of(-1, 1)).toThrowError('Invalid object number: -1');
      expect(() => PDFRef.of(1.5, 1)).toThrowError('Invalid object number: 1.5');
    });

    it('throws for invalid generation number', () => {
      expect(() => PDFRef.of(1, -1)).toThrowError('Invalid generation number: -1');
      expect(() => PDFRef.of(1, 1.5)).toThrowError('Invalid generation number: 1.5');
    });

    it('creates ref with object and generation number', () => {
      const ref = PDFRef.of(1, 2);

      expect(ref.obj).toBe(1);
      expect(ref.gen).toBe(2);
    });

    it('creates ref with object number', () => {
      const ref = PDFRef.of(1);

      expect(ref.obj).toBe(1);
      expect(ref.gen).toBe(0);
    });

    it('returns the same instance for equal object and generation numbers', () => {
      const ref1 = PDFRef.of(5, 3);
      const ref2 = PDFRef.of(5, 3);

      expect(ref1).toBe(ref2);
    });

    it('returns different instances for different object numbers', () => {
      const ref1 = PDFRef.of(1, 0);
      const ref2 = PDFRef.of(2, 0);

      expect(ref1).not.toBe(ref2);
    });

    it('returns different instances for different generation numbers', () => {
      const ref1 = PDFRef.of(1, 0);
      const ref2 = PDFRef.of(1, 1);

      expect(ref1).not.toBe(ref2);
    });
  });

  describe('write', () => {
    it('writes ref', () => {
      const ref = PDFRef.of(1, 2);

      expect(write(ref)).toBe('1 2 R');
    });
  });

  it('exposes properties objNumber and gen', () => {
    expect(PDFRef.of(1, 2).obj).toBe(1);
    expect(PDFRef.of(1, 2).gen).toBe(2);
  });
});
