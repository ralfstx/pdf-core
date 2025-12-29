import { describe, expect, it, vi } from 'vitest';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFRef } from '../core/PDFRef.ts';
import type { PDFFont } from '../font/PDFFont.ts';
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
    it('registers page in document when written', () => {
      const document = new PDFDocument();
      const page = new PDFPage(200, 300);

      document.addPage(page);
      document.write();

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

    it('registers fonts from pages', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      const addToDocument = vi.fn(() => PDFRef.of(23));
      const font = { name: 'F1', _addToDocument: addToDocument, encodeText: vi.fn() } as PDFFont;
      page.addFont(font);
      doc.addPage(page);

      doc.write();

      expect(addToDocument).toHaveBeenCalledWith(doc);
      expect(page.resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
        }),
      );
    });

    it('registers fonts added after addPage', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      const font1 = {
        name: 'F1',
        _addToDocument: vi.fn(() => PDFRef.of(23)),
        encodeText: vi.fn(),
      } as PDFFont;
      const font2 = {
        name: 'F2',
        _addToDocument: vi.fn(() => PDFRef.of(42)),
        encodeText: vi.fn(),
      } as PDFFont;
      doc.addPage(page);
      page.addFont(font1);
      page.addFont(font2);

      doc.write();

      expect(page.resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
          F2: PDFRef.of(42),
        }),
      );
    });

    it('creates URL link annotations', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      page.addLink({ type: 'url', x: 10, y: 20, width: 100, height: 50, url: 'https://example.com' });
      doc.addPage(page);

      doc.write();

      const annots = page.pageDict.get('Annots') as PDFArray;
      expect(annots.size()).toBe(1);
      const annotRef = annots.at(0) as PDFRef;
      const annot = doc.context.getObject(annotRef) as PDFDict;
      expect(annot.get('Subtype')).toEqual(expect.objectContaining({ name: 'Link' }));
      expect(annot.get('Rect')).toEqual(PDFArray.of([10, 20, 110, 70]));
      const action = annot.get('A') as PDFDict;
      expect(action.get('S')).toEqual(expect.objectContaining({ name: 'URI' }));
      expect(action.get('URI')).toEqual(expect.objectContaining({ string: 'https://example.com' }));
    });

    it('creates destination link annotations', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      page.addLink({ type: 'destination', x: 10, y: 20, width: 100, height: 50, destination: 'chapter1' });
      doc.addPage(page);

      doc.write();

      const annots = page.pageDict.get('Annots') as PDFArray;
      const annotRef = annots.at(0) as PDFRef;
      const annot = doc.context.getObject(annotRef) as PDFDict;
      const action = annot.get('A') as PDFDict;
      expect(action.get('S')).toEqual(expect.objectContaining({ name: 'GoTo' }));
      expect(action.get('D')).toEqual(expect.objectContaining({ string: 'chapter1' }));
    });

    it('registers named destinations', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      page.addDestination({ name: 'chapter1', x: 0, y: 300 });
      doc.addPage(page);

      doc.write();

      const names = doc.catalog.get('Names') as PDFDict;
      const dests = names.get('Dests') as PDFDict;
      const destNames = dests.get('Names') as PDFArray;
      expect(destNames.size()).toBe(2); // name, destination array
      expect(destNames.at(0)).toEqual(expect.objectContaining({ string: 'chapter1' }));
      const destArray = destNames.at(1) as PDFArray;
      expect(destArray.at(1)).toEqual(expect.objectContaining({ name: 'XYZ' }));
    });

    it('throws on duplicate destination names', () => {
      const doc = new PDFDocument();
      const page1 = new PDFPage(200, 300);
      const page2 = new PDFPage(200, 300);
      page1.addDestination({ name: 'chapter1', x: 0, y: 300 });
      page2.addDestination({ name: 'chapter1', x: 0, y: 300 });
      doc.addPage(page1);
      doc.addPage(page2);

      expect(() => doc.write()).toThrow('Duplicate destination name chapter1');
    });
  });
});

function toString(data: Uint8Array) {
  return String.fromCharCode(...data);
}
