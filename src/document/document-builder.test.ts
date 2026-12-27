import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { MockFont } from '../test-utils.ts';
import { DocumentBuilder } from './document-builder.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFPage } from './pdf-page.ts';

describe('DocumentBuilder', () => {
  let document: PDFDocument;
  let docBuilder: DocumentBuilder;

  beforeEach(() => {
    document = new PDFDocument();
    docBuilder = new DocumentBuilder(document);
  });

  describe('constructor', () => {
    it('creates a context', () => {
      expect(docBuilder.context).toBeDefined();
      expect(docBuilder.context.size).toBe(1); // catalog
    });

    it('creates a catalog with Type', () => {
      expect(docBuilder.catalog.get('Type')).toEqual(PDFName.of('Catalog'));
    });

    it('registers catalog in context', () => {
      let catalogRef: PDFRef | undefined;
      for (const [ref, obj] of docBuilder.context.objects()) {
        if (obj === docBuilder.catalog) {
          catalogRef = ref;
          break;
        }
      }

      expect(catalogRef).toBeDefined();
    });
  });

  describe('registerResource', () => {
    it('delegates to resource.register with context', () => {
      const font = new MockFont('f1');
      font.register.mockReturnValue(PDFRef.of(23));

      const ref = docBuilder.registerResource(font);

      expect(font.register).toHaveBeenCalledWith(docBuilder.context);
      expect(ref).toEqual(PDFRef.of(23));
    });
  });

  describe('write', () => {
    it('registers pages dict in context', () => {
      document.addPage(new PDFPage(600, 800));

      docBuilder.write({ compression: { enabled: false } });

      const pagesDict = docBuilder.context.getObject(docBuilder.catalog.get('Pages') as PDFRef) as PDFDict;
      expect(pagesDict.get('Type')).toEqual(PDFName.of('Pages'));
      expect(pagesDict.get('Kids')).toBeInstanceOf(PDFArray);
    });

    it('sorts named destinations across pages', () => {
      const page1 = new PDFPage(200, 300);
      const page2 = new PDFPage(200, 300);
      page1.addDestination({ name: 'b', x: 0, y: 300 });
      page1.addDestination({ name: 'c', x: 0, y: 200 });
      page2.addDestination({ name: 'a', x: 0, y: 100 });
      document.addPage(page1);
      document.addPage(page2);

      docBuilder.write();

      const names = getNames('Dests');
      expect([0, 2, 4].map((i) => names.at(i))).toEqual(['a', 'b', 'c'].map((name) => PDFString.of(name)));
      expect([1, 3, 5].map((i) => (names.at(i) as PDFArray).at(3))).toEqual(
        [100, 300, 200].map((y) => PDFNumber.of(y)),
      );
    });

    it('throws on duplicate destination names', () => {
      const page1 = new PDFPage(200, 300);
      const page2 = new PDFPage(200, 300);
      page1.addDestination({ name: 'Łódź', x: 0, y: 300 });
      page2.addDestination({ name: 'Łódź', x: 0, y: 300 });
      document.addPage(page1);
      document.addPage(page2);

      expect(() => docBuilder.write()).toThrow('Duplicate destination name Łódź');
    });

    it('throws on destination names that differ only in the form of their accents', () => {
      const page = new PDFPage(200, 300);
      page.addDestination({ name: 'caf\u00e9', x: 0, y: 300 });
      page.addDestination({ name: 'cafe\u0301', x: 0, y: 200 });
      document.addPage(page);

      expect(() => docBuilder.write()).toThrow('Duplicate destination name');
    });

    it('sorts embedded files by name', () => {
      const content = new Uint8Array([1, 2, 3]);
      document.addEmbeddedFile({ content, fileName: 'b.txt' });
      document.addEmbeddedFile({ content, fileName: 'a.txt' });

      docBuilder.write();

      const names = getNames('EmbeddedFiles');
      expect(names.at(0)).toEqual(PDFString.unicode('a.txt'));
      expect(names.at(2)).toEqual(PDFString.unicode('b.txt'));
      const fileSpec = docBuilder.context.getObject(names.at(1) as PDFRef) as PDFDict;
      expect(fileSpec.get('F')).toEqual(PDFString.of('a.txt'));
    });

    it('throws when called twice', () => {
      docBuilder.write();

      expect(() => docBuilder.write()).toThrow('write() can only be called once');
    });

    it('writes PDF with header, objects, xref, and trailer', () => {
      const bytes = docBuilder.write({
        compression: { enabled: false },
        useObjectStreams: false,
        xrefStyle: 'table',
      });

      const pdfString = new TextDecoder().decode(bytes);
      expect(pdfString.startsWith('%PDF-1.7')).toBe(true);
      expect(pdfString).toContain('trailer');
      expect(pdfString).toContain('startxref');
      expect(pdfString.endsWith('%%EOF\n')).toBe(true);
    });
  });

  function getNames(tree: 'Dests' | 'EmbeddedFiles'): PDFArray {
    const names = docBuilder.catalog.get('Names') as PDFDict;
    return (names.get(tree) as PDFDict).get('Names') as PDFArray;
  }
});
