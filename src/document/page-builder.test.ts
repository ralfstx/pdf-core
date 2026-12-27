import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { createTestJpeg, MockFont } from '../test-utils.ts';
import { ContentStream } from './content-stream.ts';
import { DocumentBuilder } from './document-builder.ts';
import { PageBuilder } from './page-builder.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFFormXObject } from './pdf-form-xobject.ts';
import { PDFImage } from './pdf-image.ts';
import { PDFPage } from './pdf-page.ts';
import { PDFShading } from './pdf-shading.ts';
import { PDFShadingPattern } from './pdf-shading-pattern.ts';

describe('PageBuilder', () => {
  describe('build', () => {
    let docBuilder: DocumentBuilder;

    beforeEach(() => {
      const document = new PDFDocument();
      docBuilder = new DocumentBuilder(document);
    });

    afterEach(() => {});

    it('registers page dict', () => {
      const page = new PDFPage(200, 300);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      expect(pageDict).toBeInstanceOf(PDFDict);
      expect(pageDict.get('Type')).toEqual(PDFName.of('Page'));
      expect(pageDict.get('Parent')).toBe(docBuilder.catalog.get('Pages'));
      expect(pageDict.get('Resources')).toBeInstanceOf(PDFDict);
      expect(pageDict.get('Contents')).toBeInstanceOf(PDFRef);
      expect(pageDict.get('MediaBox')).toEqual(PDFArray.of([0, 0, 200, 300]));
    });

    it('does not include Rotate entry when rotation is 0', () => {
      const page = new PDFPage(200, 300);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      expect(pageDict.get('Rotate')).toBeUndefined();
    });

    it('includes Rotate entry when rotation is set', () => {
      const page = new PDFPage(200, 300);
      page.rotation = 90;

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      expect(pageDict.get('Rotate')).toEqual(PDFNumber.of(90));
    });

    it('creates content stream', () => {
      const page = new PDFPage(200, 300);
      page.contentStream.beginText();
      page.contentStream.moveTextPosition(50, 100);
      page.contentStream.showText(PDFString.of('Test'));
      page.contentStream.endText();

      const ref = new PageBuilder(page, docBuilder).build({ compression: { enabled: false } });

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const contentStream = docBuilder.context.getObject(pageDict.get('Contents') as PDFRef) as PDFStream;
      const contentString = new TextDecoder().decode(contentStream.content);

      expect(contentString).toBe('BT\n50 100 Td\n(Test) Tj\nET\n');
    });

    it('creates compressed content stream', () => {
      const page = new PDFPage(200, 300);
      page.contentStream.beginText().endText();

      const ref = new PageBuilder(page, docBuilder).build({ compression: { enabled: true } });

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const contentStream = docBuilder.context.getObject(pageDict.get('Contents') as PDFRef) as PDFStream;
      expect(contentStream.dict.get('Filter')).toEqual(PDFName.of('FlateDecode'));
    });

    it('registers fonts from page', () => {
      const font1 = new MockFont('f1');
      font1.register.mockReturnValue(PDFRef.of(23));
      const font2 = new MockFont('f2');
      font2.register.mockReturnValue(PDFRef.of(42));
      const page = new PDFPage(200, 300);
      page.contentStream.beginText();
      page.contentStream.setFontAndSize(font1, 12);
      page.contentStream.setFontAndSize(font2, 12);
      page.contentStream.setFontAndSize(font1, 12);
      page.contentStream.endText();

      const ref = new PageBuilder(page, docBuilder).build();

      expect(font1.register).toHaveBeenCalledWith(docBuilder.context);
      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      expect(resourcesDict.get('Font')).toEqual(
        PDFDict.of({
          F1: PDFRef.of(23),
          F2: PDFRef.of(42),
        }),
      );
    });

    it('registers images from page as XObjects', () => {
      const jpeg1 = createTestJpeg(100, 80);
      const jpeg2 = createTestJpeg(200, 150);
      const image1 = PDFImage.fromJpeg(jpeg1);
      const image2 = PDFImage.fromJpeg(jpeg2);
      const page = new PDFPage(400, 300);
      page.contentStream.drawImage(image1);
      page.contentStream.drawImage(image2);
      page.contentStream.drawImage(image1); // Same image again

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const xObjectDict = resourcesDict.get('XObject') as PDFDict;
      expect(xObjectDict).toBeInstanceOf(PDFDict);
      expect(xObjectDict.get('Im1')).toBeInstanceOf(PDFRef);
      expect(xObjectDict.get('Im2')).toBeInstanceOf(PDFRef);
      // Same image should not create a third entry
      expect(xObjectDict.get('Im3')).toBeUndefined();
    });

    it('registers shadings from page in Shading resource dict', () => {
      const shading1 = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [
          { offset: 0, color: { colorSpace: 'DeviceRGB', components: [1, 0, 0] } },
          { offset: 1, color: { colorSpace: 'DeviceRGB', components: [0, 0, 1] } },
        ],
      });
      const shading2 = PDFShading.radial({
        coords: [50, 50, 0, 50, 50, 40],
        stops: [
          { offset: 0, color: { colorSpace: 'DeviceRGB', components: [1, 0, 0] } },
          { offset: 1, color: { colorSpace: 'DeviceRGB', components: [0, 0, 1] } },
        ],
      });
      const page = new PDFPage(400, 300);
      page.contentStream.paintShading(shading1);
      page.contentStream.paintShading(shading2);
      page.contentStream.paintShading(shading1); // Same shading again

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const shadingDict = resourcesDict.get('Shading') as PDFDict;
      expect(shadingDict).toBeInstanceOf(PDFDict);
      expect(shadingDict.get('Sh1')).toBeInstanceOf(PDFRef);
      expect(shadingDict.get('Sh2')).toBeInstanceOf(PDFRef);
      // Same shading should not create a third entry
      expect(shadingDict.get('Sh3')).toBeUndefined();
    });

    it('registers form XObjects alongside images without name collisions', () => {
      const image = PDFImage.fromJpeg(createTestJpeg(100, 80));
      const formContent = new ContentStream().rect(10, 10, 30, 30).fill();
      const form = new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream: formContent });
      const page = new PDFPage(400, 300);
      page.contentStream.drawImage(image);
      page.contentStream.drawXObject(form);
      page.contentStream.drawXObject(form); // Same form again

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const xObjectDict = resourcesDict.get('XObject') as PDFDict;
      expect(xObjectDict.get('Im1')).toBeInstanceOf(PDFRef);
      expect(xObjectDict.get('Fm2')).toBeInstanceOf(PDFRef);
      expect(xObjectDict.keys()).toHaveLength(2);
    });

    it('registers shading patterns from page in Pattern resource dict', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [
          { offset: 0, color: { colorSpace: 'DeviceRGB', components: [1, 0, 0] } },
          { offset: 1, color: { colorSpace: 'DeviceRGB', components: [0, 0, 1] } },
        ],
      });
      const pattern1 = new PDFShadingPattern({ shading });
      const pattern2 = new PDFShadingPattern({ shading, matrix: [1, 0, 0, 1, 10, 20] });
      const page = new PDFPage(400, 300);
      page.contentStream.setFillPattern(pattern1);
      page.contentStream.setStrokePattern(pattern2);
      page.contentStream.setFillPattern(pattern1); // Same pattern again

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const patternDict = resourcesDict.get('Pattern') as PDFDict;
      expect(patternDict).toBeInstanceOf(PDFDict);
      expect(patternDict.get('P1')).toBeInstanceOf(PDFRef);
      expect(patternDict.get('P2')).toBeInstanceOf(PDFRef);
      // Same pattern should not create a third entry
      expect(patternDict.get('P3')).toBeUndefined();
    });

    it('creates URL link annotations', () => {
      const page = new PDFPage(200, 300);
      page.addLink({ type: 'url', x: 10, y: 20, width: 100, height: 50, url: 'https://example.com' });

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const annots = pageDict.get('Annots') as PDFArray;
      expect(annots.size()).toBe(1);
      const annotRef = annots.at(0) as PDFRef;
      const annot = docBuilder.context.getObject(annotRef) as PDFDict;
      expect(annot.get('Subtype')).toEqual(expect.objectContaining({ name: 'Link' }));
      expect(annot.get('Rect')).toEqual(PDFArray.of([10, 20, 110, 70]));
      const action = annot.get('A') as PDFDict;
      expect(action.get('S')).toEqual(expect.objectContaining({ name: 'URI' }));
      expect(action.get('URI')).toEqual(expect.objectContaining({ string: 'https://example.com' }));
    });

    it('creates destination link annotations', () => {
      const page = new PDFPage(200, 300);
      page.addLink({ type: 'destination', x: 10, y: 20, width: 100, height: 50, destination: 'chapter1' });

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const annots = pageDict.get('Annots') as PDFArray;
      const annotRef = annots.at(0) as PDFRef;
      const annot = docBuilder.context.getObject(annotRef) as PDFDict;
      const action = annot.get('A') as PDFDict;
      expect(action.get('S')).toEqual(expect.objectContaining({ name: 'GoTo' }));
      expect(action.get('D')).toEqual(expect.objectContaining({ string: 'chapter1' }));
    });

    it('supports destination names with characters outside Latin-1', () => {
      const page = new PDFPage(200, 300);
      page.addDestination({ name: 'Łódź', x: 0, y: 300 });
      page.addLink({ type: 'destination', x: 10, y: 20, width: 100, height: 50, destination: 'Łódź' });

      const ref = new PageBuilder(page, docBuilder).build();

      const dests = (docBuilder.catalog.get('Names') as PDFDict).get('Dests') as PDFDict;
      expect((dests.get('Names') as PDFArray).at(0)).toEqual(PDFString.unicode('Łódź'));
      const annots = (docBuilder.context.getObject(ref) as PDFDict).get('Annots') as PDFArray;
      const annot = docBuilder.context.getObject(annots.at(0) as PDFRef) as PDFDict;
      expect((annot.get('A') as PDFDict).get('D')).toEqual(PDFString.unicode('Łódź'));
    });

    it('matches destination names regardless of the form of their accents', () => {
      const page = new PDFPage(200, 300);
      page.addDestination({ name: 'caf\u00e9', x: 0, y: 300 });
      page.addLink({ type: 'destination', x: 10, y: 20, width: 100, height: 50, destination: 'cafe\u0301' });

      const ref = new PageBuilder(page, docBuilder).build();

      const dests = (docBuilder.catalog.get('Names') as PDFDict).get('Dests') as PDFDict;
      expect((dests.get('Names') as PDFArray).at(0)).toEqual(PDFString.of('caf\u00e9'));
      const annots = (docBuilder.context.getObject(ref) as PDFDict).get('Annots') as PDFArray;
      const annot = docBuilder.context.getObject(annots.at(0) as PDFRef) as PDFDict;
      expect((annot.get('A') as PDFDict).get('D')).toEqual(PDFString.of('caf\u00e9'));
    });

    it('registers named destinations', () => {
      const page = new PDFPage(200, 300);
      page.addDestination({ name: 'chapter1', x: 0, y: 300 });

      new PageBuilder(page, docBuilder).build();

      const names = docBuilder.catalog.get('Names') as PDFDict;
      const dests = names.get('Dests') as PDFDict;
      const destNames = dests.get('Names') as PDFArray;
      expect(destNames.size()).toBe(2); // name, destination array
      expect(destNames.at(0)).toEqual(expect.objectContaining({ string: 'chapter1' }));
      const destArray = destNames.at(1) as PDFArray;
      expect(destArray.at(1)).toEqual(expect.objectContaining({ name: 'XYZ' }));
    });
  });
});
