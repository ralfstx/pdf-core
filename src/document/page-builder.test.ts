import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFFont } from '../font/pdf-font.ts';
import type { PDFStream } from '../index.ts';
import { PDFContext } from '../index.ts';
import { PageBuilder } from './page-builder.ts';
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

describe('PageBuilder', () => {
  describe('build', () => {
    let context: PDFContext;
    let catalog: PDFDict;
    let parentRef: PDFRef;

    beforeEach(() => {
      context = new PDFContext();
      catalog = PDFDict.of({});
      parentRef = PDFRef.of(1);
    });

    afterEach(() => {});

    it('registers page dict', () => {
      const page = new PDFPage(200, 300);

      const ref = new PageBuilder(page, context, catalog, parentRef).build();

      const pageDict = context.getObject(ref) as PDFDict;
      expect(pageDict).toBeInstanceOf(PDFDict);
      expect(pageDict.get('Type')).toEqual(PDFName.of('Page'));
      expect(pageDict.get('Parent')).toBe(parentRef);
      expect(pageDict.get('Resources')).toBeInstanceOf(PDFDict);
      expect(pageDict.get('Contents')).toBeInstanceOf(PDFRef);
      expect(pageDict.get('MediaBox')).toEqual(PDFArray.of([0, 0, 200, 300]));
    });

    it('creates content stream', () => {
      const page = new PDFPage(200, 300);
      page.addInstructions(new PDFInstruction('BT'));
      page.addInstructions(new PDFInstruction('Td', 50, 100));
      page.addInstructions(new PDFInstruction('Tj', PDFString.of('Test')));
      page.addInstructions(new PDFInstruction('ET'));

      const ref = new PageBuilder(page, context, catalog, parentRef).build();

      const pageDict = context.getObject(ref) as PDFDict;
      const contentStream = context.getObject(pageDict.get('Contents') as PDFRef) as PDFStream;
      const contentString = new TextDecoder().decode(contentStream.content);

      expect(contentString).toBe('BT\n50 100 Td\n(Test) Tj\nET\n');
    });

    it('creates compressed content stream', () => {
      const page = new PDFPage(200, 300);
      page.addInstructions(new PDFInstruction('BT'));
      page.addInstructions(new PDFInstruction('ET'));

      const ref = new PageBuilder(page, context, catalog, parentRef).build({ compress: true });

      const pageDict = context.getObject(ref) as PDFDict;
      const contentStream = context.getObject(pageDict.get('Contents') as PDFRef) as PDFStream;
      expect(contentStream.dict.get('Filter')).toEqual(PDFName.of('FlateDecode'));
    });

    it('registers fonts from page', () => {
      const font1 = new MockFont('f1');
      font1.register.mockReturnValue(PDFRef.of(23));
      const font2 = new MockFont('f2');
      font2.register.mockReturnValue(PDFRef.of(42));
      const page = new PDFPage(200, 300);
      page.addInstructions(new PDFInstruction('Tf', font1, 12));
      page.addInstructions(new PDFInstruction('Tf', font2, 12));
      page.addInstructions(new PDFInstruction('Tf', font1, 12));

      const ref = new PageBuilder(page, context, catalog, parentRef).build();

      expect(font1.register).toHaveBeenCalledWith(context);
      const pageDict = context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      expect(resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
          F2: PDFRef.of(42),
        }),
      );
    });

    it('creates URL link annotations', () => {
      const page = new PDFPage(200, 300);
      page.addLink({ type: 'url', x: 10, y: 20, width: 100, height: 50, url: 'https://example.com' });

      const ref = new PageBuilder(page, context, catalog, parentRef).build();

      const pageDict = context.getObject(ref) as PDFDict;
      const annots = pageDict.get('Annots') as PDFArray;
      expect(annots.size()).toBe(1);
      const annotRef = annots.at(0) as PDFRef;
      const annot = context.getObject(annotRef) as PDFDict;
      expect(annot.get('Subtype')).toEqual(expect.objectContaining({ name: 'Link' }));
      expect(annot.get('Rect')).toEqual(PDFArray.of([10, 20, 110, 70]));
      const action = annot.get('A') as PDFDict;
      expect(action.get('S')).toEqual(expect.objectContaining({ name: 'URI' }));
      expect(action.get('URI')).toEqual(expect.objectContaining({ string: 'https://example.com' }));
    });

    it('creates destination link annotations', () => {
      const page = new PDFPage(200, 300);
      page.addLink({ type: 'destination', x: 10, y: 20, width: 100, height: 50, destination: 'chapter1' });

      const ref = new PageBuilder(page, context, catalog, parentRef).build();

      const pageDict = context.getObject(ref) as PDFDict;
      const annots = pageDict.get('Annots') as PDFArray;
      const annotRef = annots.at(0) as PDFRef;
      const annot = context.getObject(annotRef) as PDFDict;
      const action = annot.get('A') as PDFDict;
      expect(action.get('S')).toEqual(expect.objectContaining({ name: 'GoTo' }));
      expect(action.get('D')).toEqual(expect.objectContaining({ string: 'chapter1' }));
    });

    it('registers named destinations', () => {
      const page = new PDFPage(200, 300);
      page.addDestination({ name: 'chapter1', x: 0, y: 300 });

      new PageBuilder(page, context, catalog, parentRef).build();

      const names = catalog.get('Names') as PDFDict;
      const dests = names.get('Dests') as PDFDict;
      const destNames = dests.get('Names') as PDFArray;
      expect(destNames.size()).toBe(2); // name, destination array
      expect(destNames.at(0)).toEqual(expect.objectContaining({ string: 'chapter1' }));
      const destArray = destNames.at(1) as PDFArray;
      expect(destArray.at(1)).toEqual(expect.objectContaining({ name: 'XYZ' }));
    });

    it('throws on duplicate destination names', () => {
      const page1 = new PDFPage(200, 300);
      const page2 = new PDFPage(200, 300);
      page1.addDestination({ name: 'chapter1', x: 0, y: 300 });
      page2.addDestination({ name: 'chapter1', x: 0, y: 300 });
      new PageBuilder(page1, context, catalog, parentRef).build();

      expect(() => new PageBuilder(page2, context, catalog, parentRef).build()).toThrow(
        'Duplicate destination name chapter1',
      );
    });
  });
});
