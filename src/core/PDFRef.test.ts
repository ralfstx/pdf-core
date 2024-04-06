import { describe, expect, it } from 'vitest';

import { PDFRef } from './PDFRef.ts';
import { write } from './test-utils.ts';

describe('PDFRef', () => {
  describe('constructor', () => {
    it('throws for invalid object number', () => {
      expect(() => new PDFRef(-1, 1)).toThrowError('Invalid object number: -1');
      expect(() => new PDFRef(1.5, 1)).toThrowError('Invalid object number: 1.5');
    });

    it('throws for invalid generation number', () => {
      expect(() => new PDFRef(1, -1)).toThrowError('Invalid generation number: -1');
      expect(() => new PDFRef(1, 1.5)).toThrowError('Invalid generation number: 1.5');
    });

    it('creates ref with object and generation number', () => {
      const ref = new PDFRef(1, 2);

      expect(ref.obj).toBe(1);
      expect(ref.gen).toBe(2);
    });

    it('creates ref with object number', () => {
      const ref = new PDFRef(1);

      expect(ref.obj).toBe(1);
      expect(ref.gen).toBe(0);
    });
  });

  describe('write', () => {
    it('writes ref', () => {
      const ref = new PDFRef(1, 2);

      expect(write(ref)).toBe('1 2 R');
    });
  });

  it('exposes immutable properties objNumber and gen', () => {
    expect(Object.getOwnPropertyDescriptors(new PDFRef(1, 2))).toEqual({
      obj: {
        value: 1,
        writable: false,
        enumerable: true,
        configurable: false,
      },
      gen: {
        value: 2,
        writable: false,
        enumerable: true,
        configurable: false,
      },
    });
  });
});
