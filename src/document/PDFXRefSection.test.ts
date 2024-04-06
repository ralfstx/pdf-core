import { PDFRef } from 'src/core/PDFRef.ts';
import { write } from 'src/core/test-utils.ts';
import { describe, expect, it } from 'vitest';

import { PDFXRefSection } from './PDFXRefSection.ts';

describe('PDFXRefSection', () => {
  describe('write', () => {
    it('writes empty xref section', () => {
      const xref = new PDFXRefSection();

      expect(write(xref)).toBe('xref\n' + '0 0\n');
    });

    it('writes subsection with one entry', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(new PDFRef(0, 65535), 23, true);

      expect(write(xref)).toBe('xref\n' + '0 1\n' + '0000000023 65535 f \n');
    });

    it('writes subsection with multiple entries', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(new PDFRef(0, 65535), 23, true);
      xref.addEntry(new PDFRef(1, 0), 42);
      xref.addEntry(new PDFRef(2, 1), 71);

      expect(write(xref)).toBe(
        'xref\n' +
          '0 3\n' +
          '0000000023 65535 f \n' +
          '0000000042 00000 n \n' +
          '0000000071 00001 n \n',
      );
    });

    it('writes multiple subsections (last subsection with single entry)', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(new PDFRef(1, 0), 11);
      xref.addEntry(new PDFRef(2, 1), 22);

      xref.addEntry(new PDFRef(5, 0), 55);

      expect(write(xref)).toBe(
        'xref\n' +
          '1 2\n' +
          '0000000011 00000 n \n' +
          '0000000022 00001 n \n' +
          '5 1\n' +
          '0000000055 00000 n \n',
      );
    });

    it('writes multiple subsections (last subsection with multiple entries)', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(new PDFRef(1, 0), 11);
      xref.addEntry(new PDFRef(2, 1), 22);

      xref.addEntry(new PDFRef(5, 2), 55);
      xref.addEntry(new PDFRef(6, 3), 66);

      expect(write(xref)).toBe(
        'xref\n' +
          '1 2\n' +
          '0000000011 00000 n \n' +
          '0000000022 00001 n \n' +
          '5 2\n' +
          '0000000055 00002 n \n' +
          '0000000066 00003 n \n',
      );
    });
  });
});
