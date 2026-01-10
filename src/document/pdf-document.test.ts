import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFFont } from '../font/pdf-font.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFInstruction } from './pdf-instruction.ts';
import { PDFPage } from './pdf-page.ts';

class MockFont extends PDFFont {
  readonly key: string;
  register = vi.fn(() => PDFRef.of(1));
  encodeText = vi.fn((text: string) => PDFString.of(text));

  constructor(key: string) {
    super();
    this.key = key;
  }
}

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

      expect(document.pages).toEqual([page]);
    });
  });

  describe('write', () => {
    beforeEach(() => {
      // Mock Date to return a fixed timestamp for predictable CreationDate/ModDate
      const fixedDate = new Date('2025-01-01T12:00:00Z');
      vi.useFakeTimers();
      vi.setSystemTime(fixedDate);
      vi.stubEnv('TZ', 'UTC');
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    });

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

    it('registers pages', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);

      doc.addPage(page);
      doc.write();

      expect(doc.pagesDict).toEqual(
        PDFDict.of({
          Type: 'Pages',
          Kids: expect.any(PDFArray) as PDFArray,
          Count: 1,
        }),
      );
      const kids = doc.pagesDict.get('Kids') as PDFArray;
      expect(kids.size()).toBe(1);
      const pageDict = doc.context.getObject(kids.at(0) as PDFRef) as PDFDict;

      expect(pageDict).toBeInstanceOf(PDFDict);
      expect(pageDict.get('Type')).toEqual(PDFName.of('Page'));
      expect(pageDict.get('Parent')).toBeInstanceOf(PDFRef);
      expect(pageDict.get('Resources')).toBeInstanceOf(PDFDict);
      expect(pageDict.get('Contents')).toBeInstanceOf(PDFRef);
      expect(pageDict.get('MediaBox')).toEqual(PDFArray.of([0, 0, 200, 300]));
    });

    it('registers fonts from pages', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      const font = new MockFont('f1');
      font.register.mockReturnValue(PDFRef.of(23));
      page.addInstructions(new PDFInstruction('Tf', font, 12));
      doc.addPage(page);

      doc.write();

      expect(font.register).toHaveBeenCalledWith(doc.context);
      const pageRef = (doc.pagesDict.get('Kids') as PDFArray).at(0) as PDFRef;
      const pageDict = doc.context.getObject(pageRef) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      expect(resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
        }),
      );
    });

    it('registers fonts added after addPage', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      const font1 = new MockFont('f1');
      font1.register.mockReturnValue(PDFRef.of(23));
      const font2 = new MockFont('f2');
      font2.register.mockReturnValue(PDFRef.of(42));
      doc.addPage(page);
      page.addInstructions(new PDFInstruction('Tf', font1, 12));
      page.addInstructions(new PDFInstruction('Tf', font2, 12));

      doc.write();

      const pageRef = (doc.pagesDict.get('Kids') as PDFArray).at(0) as PDFRef;
      const pageDict = doc.context.getObject(pageRef) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      expect(resourcesDict.get('Font')).toEqual(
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

      const pageRef = (doc.pagesDict.get('Kids') as PDFArray).at(0) as PDFRef;
      const pageDict = doc.context.getObject(pageRef) as PDFDict;
      const annots = pageDict.get('Annots') as PDFArray;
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

      const pageRef = (doc.pagesDict.get('Kids') as PDFArray).at(0) as PDFRef;
      const pageDict = doc.context.getObject(pageRef) as PDFDict;
      const annots = pageDict.get('Annots') as PDFArray;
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

    it('does not include Info dict when no info is set', () => {
      const doc = new PDFDocument();

      const dataString = toString(doc.write());

      expect(dataString).not.toMatch(/\/Info/);
    });

    it('includes Info dict with title', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'My Document' });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Info \d+ \d+ R/);
      expect(dataString).toMatch(/\/Title <FEFF004D007900200044006F00630075006D0065006E0074>/);
    });

    it('includes Info dict with author', () => {
      const doc = new PDFDocument();
      doc.setInfo({ author: 'John Doe' });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Author <FEFF004A006F0068006E00200044006F0065>/);
    });

    it('includes Info dict with creation date', () => {
      const doc = new PDFDocument();
      // Use a fixed date for testing (UTC+0)
      const date = new Date('2025-12-30T10:30:45Z');
      doc.setInfo({ creationDate: date });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/CreationDate \(D:20251230103045Z\)/);
    });

    it('accepts info via constructor options', () => {
      const doc = new PDFDocument({ info: { title: 'Test Title' } });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Title/);
    });

    it('overwrites info from previous setInfo call', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'My Title' });
      doc.setInfo({ author: 'My Author' });

      const dataString = toString(doc.write());

      expect(dataString).not.toMatch(/\/Title/);
      expect(dataString).toMatch(/\/Author/);
    });

    it('includes all metadata fields', () => {
      const doc = new PDFDocument();
      doc.setInfo({
        title: 'Title',
        author: 'Author',
        subject: 'Subject',
        keywords: 'key1, key2',
        creator: 'Creator App',
        producer: 'Producer App',
      });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Title/);
      expect(dataString).toMatch(/\/Author/);
      expect(dataString).toMatch(/\/Subject/);
      expect(dataString).toMatch(/\/Keywords/);
      expect(dataString).toMatch(/\/Creator/);
      expect(dataString).toMatch(/\/Producer/);
    });

    it('includes custom metadata fields', () => {
      const doc = new PDFDocument();
      doc.setInfo({
        title: 'My Document',
        Department: 'Engineering',
        ProjectID: 'PROJ-123',
        foo: 'bar',
      });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Title/);
      expect(dataString).toMatch(/\/Department <FEFF0045006E00670069006E0065006500720069006E0067>/);
      expect(dataString).toMatch(/\/ProjectID <FEFF00500052004F004A002D003100320033>/);

      expect(dataString).toMatch(/\/foo <FEFF006200610072>/);
    });

    it('handles custom date fields', () => {
      const doc = new PDFDocument();
      const reviewDate = new Date('2025-12-25T12:00:00Z');
      doc.setInfo({
        ReviewDate: reviewDate,
      });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/ReviewDate \(D:20251225120000Z\)/);
    });

    it('always includes ModDate even if not set', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'Test' });

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/ModDate \(D:20250101120000Z\)/);
    });

    it('embeds files added with addEmbeddedFile', () => {
      const doc = new PDFDocument();
      doc.addEmbeddedFile({
        content: new TextEncoder().encode('Hello, World!'),
        fileName: 'test.txt',
        mimeType: 'text/plain',
        description: 'A test file',
        afRelationship: 'Data',
      });

      const dataString = toString(doc.write());

      // Check presentation in PDF data
      expect(dataString).toMatch(/\/EmbeddedFiles/);
      expect(dataString).toMatch(/\/Type \/EmbeddedFile/);
      expect(dataString).toMatch(/\/Type \/Filespec/);
      expect(dataString).toMatch(/\/F \(test.txt\)/);
      expect(dataString).toMatch(/\/UF <FEFF0074006500730074002E007400780074>/); // "test.txt" in UTF-16BE
      expect(dataString).toMatch(/\/AF/);
    });
  });
});

function toString(data: Uint8Array) {
  return String.fromCharCode(...data);
}
