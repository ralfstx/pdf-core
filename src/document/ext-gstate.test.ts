import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFBool } from '../core/pdf-bool.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { DocumentBuilder } from './document-builder.ts';
import { ExtGState } from './ext-gstate.ts';
import { PageBuilder } from './page-builder.ts';
import { PDFContext } from './pdf-context.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFPage } from './pdf-page.ts';

describe('ExtGState', () => {
  describe('key', () => {
    it('generates unique key for different options', () => {
      const gs1 = new ExtGState({ fillOpacity: 0.5 });
      const gs2 = new ExtGState({ fillOpacity: 0.8 });
      const gs3 = new ExtGState({ fillOpacity: 0.5 });

      expect(gs1.key).not.toBe(gs2.key);
      expect(gs1.key).toBe(gs3.key);
    });

    it('includes all properties in key', () => {
      const gs1 = new ExtGState({ fillOpacity: 0.5, blendMode: 'Multiply' });
      const gs2 = new ExtGState({ fillOpacity: 0.5 });

      expect(gs1.key).not.toBe(gs2.key);
    });

    it('starts with gs: prefix', () => {
      const gs = new ExtGState({ fillOpacity: 0.5 });

      expect(gs.key).toMatch(/^gs:/);
    });

    it('is not affected by mutation of the original dashPattern array', () => {
      const dashArray = [3, 2];
      const gs = new ExtGState({ dashPattern: [dashArray, 0] });
      const originalKey = gs.key;

      dashArray.push(5);

      expect(gs.key).toBe(originalKey);
      expect(gs.options.dashPattern).toEqual([[3, 2], 0]);
    });
  });

  describe('options', () => {
    it('exposes stroke opacity', () => {
      const gs = new ExtGState({ strokeOpacity: 0.7 });
      expect(gs.options.strokeOpacity).toBe(0.7);
    });

    it('exposes fill opacity', () => {
      const gs = new ExtGState({ fillOpacity: 0.3 });
      expect(gs.options.fillOpacity).toBe(0.3);
    });

    it('exposes blend mode', () => {
      const gs = new ExtGState({ blendMode: 'Multiply' });
      expect(gs.options.blendMode).toBe('Multiply');
    });

    it('exposes line width', () => {
      const gs = new ExtGState({ lineWidth: 2.5 });
      expect(gs.options.lineWidth).toBe(2.5);
    });

    it('exposes line cap', () => {
      const gs = new ExtGState({ lineCap: 1 });
      expect(gs.options.lineCap).toBe(1);
    });

    it('exposes line join', () => {
      const gs = new ExtGState({ lineJoin: 2 });
      expect(gs.options.lineJoin).toBe(2);
    });

    it('exposes miter limit', () => {
      const gs = new ExtGState({ miterLimit: 10 });
      expect(gs.options.miterLimit).toBe(10);
    });

    it('exposes dash pattern', () => {
      const gs = new ExtGState({ dashPattern: [[3, 2], 0] });
      expect(gs.options.dashPattern).toEqual([[3, 2], 0]);
    });

    it('exposes rendering intent', () => {
      const gs = new ExtGState({ renderingIntent: 'Perceptual' });
      expect(gs.options.renderingIntent).toBe('Perceptual');
    });

    it('returns undefined for unset properties', () => {
      const gs = new ExtGState({});
      expect(gs.options.strokeOpacity).toBeUndefined();
      expect(gs.options.fillOpacity).toBeUndefined();
      expect(gs.options.blendMode).toBeUndefined();
    });
  });

  describe('register', () => {
    let context: PDFContext;

    beforeEach(() => {
      context = new PDFContext();
    });

    it('creates ExtGState dictionary with Type', () => {
      const gs = new ExtGState({ fillOpacity: 0.5 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('Type')).toEqual(PDFName.of('ExtGState'));
    });

    it('sets stroke opacity (CA)', () => {
      const gs = new ExtGState({ strokeOpacity: 0.8 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('CA')).toEqual(PDFNumber.of(0.8));
    });

    it('sets fill opacity (ca)', () => {
      const gs = new ExtGState({ fillOpacity: 0.5 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('ca')).toEqual(PDFNumber.of(0.5));
    });

    it('sets blend mode (BM)', () => {
      const gs = new ExtGState({ blendMode: 'Multiply' });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('BM')).toEqual(PDFName.of('Multiply'));
    });

    it('sets line width (LW)', () => {
      const gs = new ExtGState({ lineWidth: 2.5 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('LW')).toEqual(PDFNumber.of(2.5));
    });

    it('sets line cap (LC)', () => {
      const gs = new ExtGState({ lineCap: 1 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('LC')).toEqual(PDFNumber.of(1));
    });

    it('sets line join (LJ)', () => {
      const gs = new ExtGState({ lineJoin: 2 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('LJ')).toEqual(PDFNumber.of(2));
    });

    it('sets miter limit (ML)', () => {
      const gs = new ExtGState({ miterLimit: 10 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('ML')).toEqual(PDFNumber.of(10));
    });

    it('sets dash pattern (D)', () => {
      const gs = new ExtGState({ dashPattern: [[3, 2], 1] });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('D')).toEqual(PDFArray.of([PDFArray.of([3, 2]), 1]));
    });

    it('sets rendering intent (RI)', () => {
      const gs = new ExtGState({ renderingIntent: 'Perceptual' });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('RI')).toEqual(PDFName.of('Perceptual'));
    });

    it('sets stroke overprint (OP)', () => {
      const gs = new ExtGState({ strokeOverprint: true });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('OP')).toEqual(PDFBool.of(true));
    });

    it('sets fill overprint (op)', () => {
      const gs = new ExtGState({ fillOverprint: false });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('op')).toEqual(PDFBool.of(false));
    });

    it('sets overprint mode (OPM)', () => {
      const gs = new ExtGState({ overprintMode: 1 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('OPM')).toEqual(PDFNumber.of(1));
    });

    it('sets flatness (FL)', () => {
      const gs = new ExtGState({ flatness: 50 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('FL')).toEqual(PDFNumber.of(50));
    });

    it('sets smoothness (SM)', () => {
      const gs = new ExtGState({ smoothness: 0.5 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('SM')).toEqual(PDFNumber.of(0.5));
    });

    it('sets stroke adjustment (SA)', () => {
      const gs = new ExtGState({ strokeAdjustment: true });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('SA')).toEqual(PDFBool.of(true));
    });

    it('sets alpha is shape (AIS)', () => {
      const gs = new ExtGState({ alphaIsShape: true });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('AIS')).toEqual(PDFBool.of(true));
    });

    it('sets text knockout (TK)', () => {
      const gs = new ExtGState({ textKnockout: false });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('TK')).toEqual(PDFBool.of(false));
    });

    it('omits unset properties', () => {
      const gs = new ExtGState({ fillOpacity: 0.5 });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('CA')).toBeUndefined();
      expect(dict.get('BM')).toBeUndefined();
    });

    it('sets multiple properties', () => {
      const gs = new ExtGState({
        strokeOpacity: 0.8,
        fillOpacity: 0.5,
        blendMode: 'Multiply',
        lineWidth: 2,
      });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('CA')).toEqual(PDFNumber.of(0.8));
      expect(dict.get('ca')).toEqual(PDFNumber.of(0.5));
      expect(dict.get('BM')).toEqual(PDFName.of('Multiply'));
      expect(dict.get('LW')).toEqual(PDFNumber.of(2));
    });
  });

  describe('page integration', () => {
    let docBuilder: DocumentBuilder;

    beforeEach(() => {
      const document = new PDFDocument();
      docBuilder = new DocumentBuilder(document);
    });

    it('registers ExtGState in page resources', () => {
      const gs = new ExtGState({ fillOpacity: 0.5 });
      const page = new PDFPage(200, 300);
      page.contentStream.setGraphicsState(gs);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const extGStateDict = resourcesDict.get('ExtGState') as PDFDict;
      expect(extGStateDict).toBeInstanceOf(PDFDict);
      expect(extGStateDict.get('GS1')).toBeInstanceOf(PDFRef);
    });

    it('deduplicates same ExtGState resources', () => {
      const gs1 = new ExtGState({ fillOpacity: 0.5 });
      const gs2 = new ExtGState({ fillOpacity: 0.5 }); // Same options
      const page = new PDFPage(200, 300);
      page.contentStream.setGraphicsState(gs1);
      page.contentStream.setGraphicsState(gs2);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const extGStateDict = resourcesDict.get('ExtGState') as PDFDict;
      // Should only have one entry since gs1 and gs2 have the same key
      expect(extGStateDict.get('GS1')).toBeInstanceOf(PDFRef);
      expect(extGStateDict.get('GS2')).toBeUndefined();
    });

    it('creates multiple ExtGState entries for different options', () => {
      const gs1 = new ExtGState({ fillOpacity: 0.5 });
      const gs2 = new ExtGState({ fillOpacity: 0.8 }); // Different options
      const page = new PDFPage(200, 300);
      page.contentStream.setGraphicsState(gs1);
      page.contentStream.setGraphicsState(gs2);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const extGStateDict = resourcesDict.get('ExtGState') as PDFDict;
      expect(extGStateDict.get('GS1')).toBeInstanceOf(PDFRef);
      expect(extGStateDict.get('GS2')).toBeInstanceOf(PDFRef);
    });
  });
});
