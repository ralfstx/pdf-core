import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFRef } from '../core/pdf-ref.ts';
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
    it('registers resource and returns ref', () => {
      const font = new MockFont('f1');
      font.register.mockReturnValue(PDFRef.of(23));

      const ref = docBuilder.registerResource(font);

      expect(font.register).toHaveBeenCalledWith(docBuilder.context);
      expect(ref).toEqual(PDFRef.of(23));
    });

    it('caches resource and returns same ref on subsequent calls', () => {
      const font = new MockFont('f1');
      font.register.mockReturnValue(PDFRef.of(23));

      const ref1 = docBuilder.registerResource(font);
      const ref2 = docBuilder.registerResource(font);

      expect(font.register).toHaveBeenCalledTimes(1);
      expect(ref1).toEqual(PDFRef.of(23));
      expect(ref2).toEqual(PDFRef.of(23));
    });

    it('registers different resources separately', () => {
      const font1 = new MockFont('f1');
      font1.register.mockReturnValue(PDFRef.of(23));
      const font2 = new MockFont('f2');
      font2.register.mockReturnValue(PDFRef.of(42));

      const ref1 = docBuilder.registerResource(font1);
      const ref2 = docBuilder.registerResource(font2);

      expect(font1.register).toHaveBeenCalledTimes(1);
      expect(font2.register).toHaveBeenCalledTimes(1);
      expect(ref1).toEqual(PDFRef.of(23));
      expect(ref2).toEqual(PDFRef.of(42));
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
});
