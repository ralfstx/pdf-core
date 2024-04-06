import { PDFArray } from 'src/core/PDFArray.ts';
import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFRef } from 'src/core/PDFRef.ts';
import { write } from 'src/core/test-utils.ts';
import { describe, expect, it, vi } from 'vitest';

import { PDFDocument } from './PDFDocument.ts';
import { PDFOperation } from './PDFOperation.ts';
import { PDFPage } from './PDFPage.ts';

describe('PDFPage', () => {
  describe('constructor', () => {
    it('sets width and height', () => {
      const page = new PDFPage(200, 300);

      expect(page.width).toBe(200);
      expect(page.height).toBe(300);
    });

    it('initializes pageDict', () => {
      const page = new PDFPage(200, 300);

      expect(page.pageDict).toEqual(
        PDFDict.of({
          Type: 'Page',
          Resources: new PDFDict(),
          MediaBox: PDFArray.of([0, 0, 200, 300]),
        }),
      );
    });
  });

  describe('append', () => {
    it('appends an operation to the content stream', () => {
      const page = new PDFPage(200, 300);

      page.append(new PDFOperation('foo', 23, true));
      page.append(new PDFOperation('bar', 42, false));

      expect(write(page.contentStream)).toBe(
        '<<\n  /Length 25\n>>\nstream\n' + '23 true foo\n' + '42 false bar\n' + 'endstream\n',
      );
    });
  });

  describe('_addToDocument', () => {
    it('throws if the page is already added to a document', () => {
      const page = new PDFPage(200, 300);

      page._addToDocument(new PDFDocument());

      expect(() => page._addToDocument(new PDFDocument())).toThrow(
        'PDFPage already added to a PDFDocument',
      );
    });

    it('registers the page and content stream in the document', () => {
      const page = new PDFPage(200, 300);
      const document = new PDFDocument();
      document.addPage = vi.fn();

      page._addToDocument(document);

      expect(page.document).toBe(document);
      expect(page.pageDict.get('Parent')).toBe(document.pagesRef);
      expect(page.pageDict.get('Contents')).toBeInstanceOf(PDFRef);
    });
  });
});
