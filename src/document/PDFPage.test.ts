import { describe, expect, it, vi } from 'vitest';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFName } from '../core/PDFName.ts';
import { PDFRef } from '../core/PDFRef.ts';
import { write } from '../core/test-utils.ts';
import { type PDFFont } from '../font/PDFFont.ts';
import { PDFDocument } from './PDFDocument.ts';
import { PDFInstruction } from './PDFInstruction.ts';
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

  describe('addPage', () => {
    it('returns a unique name for the font', () => {
      const page = new PDFPage(200, 300);

      const name1 = page.addFont({} as PDFFont);
      const name2 = page.addFont({} as PDFFont);

      expect(name1).toEqual(PDFName.of('F1'));
      expect(name2).toEqual(PDFName.of('F2'));
    });

    it('registers the font if document is already set', () => {
      const page = new PDFPage(200, 300);
      new PDFDocument().addPage(page);
      const font = { _addToDocument: vi.fn(() => PDFRef.of(23)) } as PDFFont;

      page.addFont(font);

      expect(page.resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
        }),
      );
    });
  });

  describe('append', () => {
    it('appends an instruction to the content stream', () => {
      const page = new PDFPage(200, 300);

      page.append(new PDFInstruction('foo', 23, true));
      page.append(new PDFInstruction('bar', 42, false));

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

      expect(page.pageDict.get('Parent')).toBe(document.pagesRef);
      expect(page.pageDict.get('Contents')).toBeInstanceOf(PDFRef);
    });

    it('registers existing fonts', () => {
      const page = new PDFPage(200, 300);
      const font1 = { _addToDocument: vi.fn(() => PDFRef.of(23)) } as PDFFont;
      const font2 = { _addToDocument: vi.fn(() => PDFRef.of(42)) } as PDFFont;
      page.addFont(font1);
      page.addFont(font2);

      new PDFDocument().addPage(page);

      expect(page.resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
          F2: PDFRef.of(42),
        }),
      );
    });
  });
});
