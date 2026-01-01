import { describe, expect, it } from 'vitest';

import { PDFNull } from './pdf-null.ts';
import { write } from './test-utils.ts';

describe('PDFNull', () => {
  describe('write', () => {
    it('writes null', () => {
      expect(write(PDFNull.Null)).toBe('null');
    });
  });
});
