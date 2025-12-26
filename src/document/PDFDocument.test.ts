import { describe, expect, it } from 'vitest';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { type PDFRef } from '../core/PDFRef.ts';
import { PDFDocument } from './PDFDocument.ts';
import { PDFPage } from './PDFPage.ts';

describe('PDFDocument', () => {
  describe('constructor', () => {
    it('sets version to 1.7 by default', () => {
      const document = new PDFDocument();

      expect(document.version).toBe('1.7');
    });

    it('accepts version via options', () => {
      const document = new PDFDocument({ version: '2.0' });

      expect(document.version).toBe('2.0');
    });
  });

  describe('addPage', () => {
    it('adds page to document', () => {
      const document = new PDFDocument();
      const page = new PDFPage(200, 300);

      document.addPage(page);

      expect(document.pagesDict).toEqual(
        PDFDict.of({
          Type: 'Pages',
          Kids: expect.any(PDFArray) as PDFArray,
          Count: 1,
        }),
      );
      const kids = document.pagesDict.get('Kids') as PDFArray;
      expect(kids.size()).toBe(1);
      expect(document.context.getObject(kids.at(0) as PDFRef)).toEqual(page.pageDict);
    });
  });

  describe('write', () => {
    it('includes PDF header with version', () => {
      const document = new PDFDocument();

      expect(toString(document.write())).toMatch(/^%PDF-1.7\n/);
    });

    it('includes PDF header with custom version', () => {
      const document = new PDFDocument({ version: '2.0' });

      expect(toString(document.write())).toMatch(/^%PDF-2.0\n/);
    });

    it('includes binary marker after header', () => {
      const document = new PDFDocument();

      const bytes = document.write();
      // Binary marker starts at byte 9 (after "%PDF-1.7\n")
      expect(bytes[9]).toBe(0x25); // %
      expect(bytes[10]).toBe(0xe2);
      expect(bytes[11]).toBe(0xe3);
      expect(bytes[12]).toBe(0xcf);
      expect(bytes[13]).toBe(0xd3);
      expect(bytes[14]).toBe(0x0a); // \n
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

    it('includes ID array in trailer', () => {
      const document = new PDFDocument();

      const dataString = toString(document.write());
      // ID array contains two identical 16-byte hex strings (32 hex chars each)
      expect(dataString).toMatch(/\/ID \[\s*<[0-9A-F]{32}>\s*<[0-9A-F]{32}>\s*\]/);
    });

    it('generates different IDs for different documents', () => {
      const doc1 = new PDFDocument();
      const doc2 = new PDFDocument();

      const id1 = toString(doc1.write()).match(/<([0-9A-F]{32})>/)?.[1];
      const id2 = toString(doc2.write()).match(/<([0-9A-F]{32})>/)?.[1];

      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
    });
  });
});

function toString(data: Uint8Array) {
  return String.fromCharCode(...data);
}
