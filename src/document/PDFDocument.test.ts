import { describe, expect, it, vi } from 'vitest';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFRef } from '../core/PDFRef.ts';
import { PDFDocument } from './PDFDocument.ts';
import { PDFPage } from './PDFPage.ts';

describe('PDFDocument', () => {
  describe('addPage', () => {
    it('adds page to document', () => {
      const document = new PDFDocument();
      document.context.addObject = vi.fn(() => new PDFRef(7));
      const page = new PDFPage(200, 300);

      document.addPage(page);

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(document.context.addObject).toHaveBeenCalledWith(page.pageDict);
      expect(document.pagesDict).toEqual(
        PDFDict.of({
          Type: 'Pages',
          Kids: PDFArray.of([new PDFRef(7)]),
          Count: 1,
        }),
      );
    });
  });

  describe('write', () => {
    it('includes PDF header', () => {
      const document = new PDFDocument();

      expect(toString(document.write())).toMatch(/^%PDF-1.7\n/);
    });

    it('includes startxref and EOF mark', () => {
      const document = new PDFDocument();

      expect(toString(document.write())).toMatch(/\nstartxref\n\d+\n%%EOF\n$/);
    });

    it('points to correct xref position', () => {
      const document = new PDFDocument();

      const dataString = toString(document.write());
      const xrefPos = parseInt(dataString.match(/\nstartxref\n(\d+)\n/)?.[1] ?? '0');
      const xref = dataString.slice(xrefPos);

      expect(xref).toMatch(/^xref\n0 \d+\n0000000000 65535 f \n/);
    });
  });
});

function toString(data: Uint8Array) {
  return String.fromCharCode(...data);
}
