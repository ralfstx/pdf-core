import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ICCColorSpace } from './icc-color-space.ts';
import type { UnsafeRenderContext, WriteOptions } from './pdf-document.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFPage } from './pdf-page.ts';

/**
 * Write options for traditional PDF format (no object streams, text xref table).
 * This makes the PDF structure easier to inspect in tests.
 */
const traditionalFormat: WriteOptions = {
  useObjectStreams: false,
  xrefStyle: 'table',
};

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

  describe('addOutputIntent', () => {
    it('adds output intent to document', () => {
      const doc = new PDFDocument();
      const intent = {
        subtype: 'GTS_PDFA1',
        outputConditionIdentifier: 'sRGB IEC61966-2.1',
        destOutputProfile: ICCColorSpace.of({ data: new Uint8Array([1, 2, 3]), numComponents: 3 }),
      };

      doc.addOutputIntent(intent);

      expect(doc.outputIntents).toEqual([intent]);
    });

    it('appends multiple output intents', () => {
      const doc = new PDFDocument();
      const intent1 = {
        subtype: 'GTS_PDFA1',
        outputConditionIdentifier: 'sRGB',
        destOutputProfile: ICCColorSpace.of({ data: new Uint8Array([1, 2, 3]), numComponents: 3 }),
      };
      const intent2 = {
        subtype: 'GTS_PDFX',
        outputConditionIdentifier: 'FOGRA39',
        destOutputProfile: ICCColorSpace.of({ data: new Uint8Array([4, 5, 6]), numComponents: 3 }),
      };

      doc.addOutputIntent(intent1);
      doc.addOutputIntent(intent2);

      expect(doc.outputIntents).toEqual([intent1, intent2]);
    });

    it('returns empty array when no output intents added', () => {
      const doc = new PDFDocument();

      expect(doc.outputIntents).toEqual([]);
    });
  });

  describe('lang', () => {
    it('sets lang via constructor options', () => {
      const doc = new PDFDocument({ lang: 'en-US' });

      expect(doc.lang).toBe('en-US');
    });

    it('returns undefined when lang is not set', () => {
      const doc = new PDFDocument();

      expect(doc.lang).toBeUndefined();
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

      const dataString = toString(document.write(traditionalFormat));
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
      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/Type \/Pages/);
      expect(dataString).toMatch(/\/Count 1/);
      expect(dataString).toMatch(/\/Type \/Page/);
      expect(dataString).toMatch(/\/MediaBox \[0 0 200 300\]/);
    });

    it('does not include /Lang when lang is not set', () => {
      const doc = new PDFDocument();

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).not.toMatch(/\/Lang/);
    });

    it('includes /Lang in catalog when set via constructor', () => {
      const doc = new PDFDocument({ lang: 'en-US' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('/Lang (en-US)');
    });

    it('includes /Lang in catalog when set via property', () => {
      const doc = new PDFDocument({ lang: 'fr-CA' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('/Lang (fr-CA)');
    });

    it('does not include Info dict when no info is set', () => {
      const doc = new PDFDocument();

      const dataString = toString(doc.write());

      expect(dataString).not.toMatch(/\/Info/);
    });

    it('includes Info dict with title', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'My Document' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/Info \d+ \d+ R/);
      expect(dataString).toMatch(/\/Title <FEFF004D007900200044006F00630075006D0065006E0074>/);
    });

    it('includes Info dict with author', () => {
      const doc = new PDFDocument();
      doc.setInfo({ author: 'John Doe' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/Author <FEFF004A006F0068006E00200044006F0065>/);
    });

    it('includes Info dict with creation date', () => {
      const doc = new PDFDocument();
      // Use a fixed date for testing (UTC+0)
      const date = new Date('2025-12-30T10:30:45Z');
      doc.setInfo({ creationDate: date });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/CreationDate \(D:20251230103045Z\)/);
    });

    it('accepts info via constructor options', () => {
      const doc = new PDFDocument({ info: { title: 'Test Title' } });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/Title/);
    });

    it('overwrites info from previous setInfo call', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'My Title' });
      doc.setInfo({ author: 'My Author' });

      const dataString = toString(doc.write(traditionalFormat));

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

      const dataString = toString(doc.write(traditionalFormat));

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

      const dataString = toString(doc.write(traditionalFormat));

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

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/ReviewDate \(D:20251225120000Z\)/);
    });

    it('always includes ModDate even if not set', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'Test' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/ModDate \(D:20250101120000Z\)/);
    });

    it('calls unsafeOnRender hooks during write', () => {
      const doc = new PDFDocument();
      const hook = vi.fn();

      doc.unsafeOnRender(hook);
      doc.write();

      expect(hook).toHaveBeenCalledTimes(1);
    });

    it('passes context, catalog, and registerResource to hook', () => {
      const doc = new PDFDocument();
      const hook = vi.fn();

      doc.unsafeOnRender(hook);
      doc.write();

      const ctx = hook.mock.calls[0][0] as UnsafeRenderContext;
      expect(ctx.context).toBeDefined();
      expect(ctx.catalog).toBeDefined();
      expect(typeof ctx.registerResource).toBe('function');
    });

    it('calls multiple unsafeOnRender hooks in order', () => {
      const doc = new PDFDocument();
      const order: number[] = [];

      doc.unsafeOnRender(() => order.push(1));
      doc.unsafeOnRender(() => order.push(2));
      doc.write();

      expect(order).toEqual([1, 2]);
    });

    it('wraps hook errors with descriptive message', () => {
      const doc = new PDFDocument();
      const cause = new Error('hook failed');

      doc.unsafeOnRender(() => {
        throw cause;
      });

      expect(() => doc.write()).toThrow(new Error('Error in onRender hook', { cause }));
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

      const dataString = toString(doc.write(traditionalFormat));

      // Check presentation in PDF data
      expect(dataString).toMatch(/\/EmbeddedFiles/);
      expect(dataString).toMatch(/\/Type \/EmbeddedFile/);
      expect(dataString).toMatch(/\/Type \/Filespec/);
      expect(dataString).toMatch(/\/F \(test.txt\)/);
      expect(dataString).toMatch(/\/UF <FEFF0074006500730074002E007400780074>/); // "test.txt" in UTF-16BE
      expect(dataString).toMatch(/\/AF/);
    });

    it('compresses content streams by default', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Filter \/FlateDecode/);
    });

    it('disables compression when compression.enabled is false', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write({ compression: { enabled: false }, ...traditionalFormat }));

      expect(dataString).not.toMatch(/\/Filter \/FlateDecode/);
    });

    it('disables compression for object streams and xref streams', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write({ compression: { enabled: false } }));

      expect(dataString).not.toMatch(/\/Filter \/FlateDecode/);
    });

    it('uses object streams by default', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Type \/ObjStm/);
    });

    it('uses xref stream by default', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write());

      expect(dataString).toMatch(/\/Type \/XRef/);
      expect(dataString).not.toContain('trailer\n<<');
    });

    it('produces smaller output with object streams than without', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'Test', author: 'Author', subject: 'Subject' });
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const withObjectStreams = doc.write();
      const withoutObjectStreams = doc.write(traditionalFormat);

      expect(withObjectStreams.length).toBeLessThan(withoutObjectStreams.length);
    });

    it('can disable object streams', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write({ useObjectStreams: false, xrefStyle: 'table' }));

      expect(dataString).not.toMatch(/\/Type \/ObjStm/);
      expect(dataString).toContain('xref\n');
      expect(dataString).toContain('trailer\n');
    });

    it('can use xref stream without object streams', () => {
      const doc = new PDFDocument();
      const page = new PDFPage(200, 300);
      doc.addPage(page);

      const dataString = toString(doc.write({ useObjectStreams: false, xrefStyle: 'stream' }));

      expect(dataString).not.toMatch(/\/Type \/ObjStm/);
      expect(dataString).toMatch(/\/Type \/XRef/);
    });

    it('does not include XMP metadata when not configured', () => {
      const doc = new PDFDocument();

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).not.toMatch(/\/Type \/Metadata/);
    });

    it('includes XMP metadata stream when unsafeXMPMetadata is set', () => {
      const doc = new PDFDocument();
      const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF/></x:xmpmeta>';
      doc.unsafeSetXMPMetadata(xmp);

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/Type \/Metadata/);
      expect(dataString).toMatch(/\/Subtype \/XML/);
      expect(dataString).toContain('<x:xmpmeta');
    });

    it('stores unsafe XMP content verbatim', () => {
      const doc = new PDFDocument();
      const xmp = '<?xpacket begin="" ?><custom>xml content</custom><?xpacket end="w"?>';
      doc.unsafeSetXMPMetadata(xmp);

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('<custom>xml content</custom>');
    });

    it('throws on empty XMP metadata string', () => {
      const doc = new PDFDocument();

      expect(() => doc.unsafeSetXMPMetadata('')).toThrow('XMP metadata must not be empty');
    });

    it('throws on whitespace-only XMP metadata string', () => {
      const doc = new PDFDocument();

      expect(() => doc.unsafeSetXMPMetadata('  \n  ')).toThrow('XMP metadata must not be empty');
    });

    it('uses last value when unsafeSetXMPMetadata is called multiple times', () => {
      const doc = new PDFDocument();
      doc.unsafeSetXMPMetadata('<first/>');
      doc.unsafeSetXMPMetadata('<second/>');

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).not.toContain('<first/>');
      expect(dataString).toContain('<second/>');
    });

    it('auto-generates XMP metadata when info is set', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'My Document' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toMatch(/\/Type \/Metadata/);
      expect(dataString).toContain('<dc:title>');
      expect(dataString).toContain('My Document');
    });

    it('includes dc:creator in auto-generated XMP', () => {
      const doc = new PDFDocument();
      doc.setInfo({ author: 'Jane Doe' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('<dc:creator>');
      expect(dataString).toContain('Jane Doe');
    });

    it('includes xmp:CreateDate in ISO 8601 in auto-generated XMP', () => {
      const doc = new PDFDocument();
      doc.setInfo({ creationDate: new Date('2025-06-15T10:30:45Z') });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('<xmp:CreateDate>2025-06-15T10:30:45Z</xmp:CreateDate>');
    });

    it('includes xmp:ModifyDate in auto-generated XMP even when not set', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'Test' });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('<xmp:ModifyDate>2025-01-01T12:00:00Z</xmp:ModifyDate>');
    });

    it('does not auto-generate XMP when unsafeXMPMetadata is set', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'My Document' });
      doc.unsafeSetXMPMetadata('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF/></x:xmpmeta>');

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).not.toContain('<dc:title>');
      expect(dataString).toContain('<x:xmpmeta');
    });

    it('merges XMP fragments into auto-generated XMP', () => {
      const doc = new PDFDocument();
      doc.setInfo({ title: 'Test' });
      doc.addXMPFragment({
        namespaceUri: 'http://example.com/ns/',
        prefix: 'ex',
        unsafeInnerXML: '<ex:Custom>value</ex:Custom>',
      });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).toContain('<dc:title>');
      expect(dataString).toContain('<ex:Custom>value</ex:Custom>');
      expect(dataString).toContain('xmlns:ex="http://example.com/ns/"');
    });

    it('ignores XMP fragments when unsafeXMPMetadata is set', () => {
      const doc = new PDFDocument();
      doc.unsafeSetXMPMetadata('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF/></x:xmpmeta>');
      doc.addXMPFragment({
        namespaceUri: 'http://example.com/ns/',
        prefix: 'ex',
        unsafeInnerXML: '<ex:Custom>value</ex:Custom>',
      });

      const dataString = toString(doc.write(traditionalFormat));

      expect(dataString).not.toContain('<ex:Custom>');
    });
  });
});

function toString(data: Uint8Array) {
  return String.fromCharCode(...data);
}
