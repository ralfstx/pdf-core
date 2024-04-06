import { describe, expect, it } from 'vitest';

import { PDFBool } from './PDFBool.ts';
import { write } from './test-utils.ts';

describe('PDFBool', () => {
  describe('of', () => {
    it('returns same instances', () => {
      expect(PDFBool.of(true)).toBe(PDFBool.of(true));
      expect(PDFBool.of(true)).toBe(PDFBool.True);
      expect(PDFBool.of(false)).toBe(PDFBool.of(false));
      expect(PDFBool.of(false)).toBe(PDFBool.False);
    });
  });

  describe('write', () => {
    it('writes true and false', () => {
      expect(write(PDFBool.True)).toBe('true');
      expect(write(PDFBool.False)).toBe('false');
    });
  });

  it('exposes immutable value property', () => {
    expect(Object.getOwnPropertyDescriptors(PDFBool.True)).toEqual({
      value: {
        value: true,
        writable: false,
        enumerable: true,
        configurable: false,
      },
    });
  });
});
