import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFBool } from '../core/pdf-bool.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { PDFStream } from '../core/pdf-stream.ts';
import type { Color } from './colors.ts';
import { ContentStream } from './content-stream.ts';
import { DocumentBuilder } from './document-builder.ts';
import type { SoftMaskOptions } from './ext-gstate.ts';
import { ExtGState } from './ext-gstate.ts';
import { PageBuilder } from './page-builder.ts';
import { PDFContext } from './pdf-context.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFFormXObject } from './pdf-form-xobject.ts';
import { PDFPage } from './pdf-page.ts';

const white: Color = { colorSpace: 'DeviceGray', components: [1] };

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

    it('is not affected by mutation of the original options object', () => {
      const options = { fillOpacity: 0.5 };
      const gs = new ExtGState(options);

      options.fillOpacity = 0.8;

      expect(gs.key).toBe(new ExtGState({ fillOpacity: 0.5 }).key);
    });

    it('includes the soft mask', () => {
      const gs1 = new ExtGState({ softMask: luminosityMask() });
      const gs2 = new ExtGState({ softMask: luminosityMask() });
      const gs3 = new ExtGState({ softMask: { type: 'Alpha', group: maskGroup() } });
      const gs4 = new ExtGState({ softMask: 'none' });
      const gs5 = new ExtGState({});

      expect(gs1.key).toBe(gs2.key);
      expect(new Set([gs1.key, gs3.key, gs4.key, gs5.key]).size).toBe(4);
    });

    it('differs for soft masks with different groups', () => {
      const other = new PDFFormXObject({
        bbox: [0, 0, 10, 10],
        group: { colorSpace: 'DeviceGray' },
        contentStream: new ContentStream().rect(0, 0, 5, 5).fill(),
      });

      const gs1 = new ExtGState({ softMask: luminosityMask() });
      const gs2 = new ExtGState({ softMask: { type: 'Luminosity', group: other } });

      expect(gs1.key).not.toBe(gs2.key);
    });

    it('differs for soft masks with different backdrop colors', () => {
      const gs1 = new ExtGState({ softMask: { ...luminosityMask(), backdrop: white } });
      const gs2 = new ExtGState({ softMask: luminosityMask() });

      expect(gs1.key).not.toBe(gs2.key);
    });

    it('is not affected by mutation of the original backdrop color', () => {
      const backdrop: Color = { colorSpace: 'DeviceGray', components: [1] };
      const gs = new ExtGState({ softMask: { ...luminosityMask(), backdrop } });
      const originalKey = gs.key;

      backdrop.components[0] = 0;

      expect(gs.key).toBe(originalKey);
    });

    it('is not affected by mutation of the returned options', () => {
      const backdrop: Color = { colorSpace: 'DeviceGray', components: [1] };
      const gs = new ExtGState({ dashPattern: [[3, 2], 0], softMask: { ...luminosityMask(), backdrop } });
      const originalKey = gs.key;

      const options = gs.options;
      const softMask = options.softMask as SoftMaskOptions;
      options.dashPattern![0].push(5);
      softMask.type = 'Alpha';
      softMask.backdrop!.components[0] = 0;

      expect(gs.key).toBe(originalKey);
      expect(gs.options.dashPattern).toEqual([[3, 2], 0]);
      expect(gs.options.softMask).toEqual({ type: 'Luminosity', group: softMask.group, backdrop });
    });
  });

  describe('soft mask validation', () => {
    it('rejects a group that is not a transparency group', () => {
      const group = new PDFFormXObject({ bbox: [0, 0, 10, 10], contentStream: new ContentStream() });

      expect(() => new ExtGState({ softMask: { type: 'Luminosity', group } })).toThrow(
        new TypeError('The group of a soft mask must be created with the `group` option'),
      );
    });

    it('rejects a luminosity mask whose group has no color space', () => {
      const group = new PDFFormXObject({ bbox: [0, 0, 10, 10], group: {}, contentStream: new ContentStream() });

      expect(() => new ExtGState({ softMask: { type: 'Luminosity', group } })).toThrow(
        new TypeError('The group of a luminosity soft mask must have a color space'),
      );
    });

    it('accepts an alpha mask whose group has no color space', () => {
      const group = new PDFFormXObject({ bbox: [0, 0, 10, 10], group: {}, contentStream: new ContentStream() });

      expect(() => new ExtGState({ softMask: { type: 'Alpha', group } })).not.toThrow();
    });

    it('rejects a backdrop color in a different color space than the group', () => {
      const backdrop: Color = { colorSpace: 'DeviceRGB', components: [1, 1, 1] };

      expect(() => new ExtGState({ softMask: { ...luminosityMask(), backdrop } })).toThrow(
        new TypeError('The backdrop color must be in the color space of the soft mask group'),
      );
    });

    it('rejects a backdrop color with a wrong number of components', () => {
      const backdrop = { colorSpace: 'DeviceGray', components: [1, 1] } as Color;

      expect(() => new ExtGState({ softMask: { ...luminosityMask(), backdrop } })).toThrow(
        new TypeError('Expected 1 color component, got 2'),
      );
    });

    it('rejects a backdrop color on an alpha mask', () => {
      const softMask: SoftMaskOptions = { type: 'Alpha', group: maskGroup(), backdrop: white };

      expect(() => new ExtGState({ softMask })).toThrow(
        new TypeError('A backdrop color is only used by luminosity soft masks'),
      );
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

    it('sets a soft mask (SMask)', () => {
      const gs = new ExtGState({ softMask: luminosityMask() });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      const sMask = dict.get('SMask') as PDFDict;
      expect(sMask.get('Type')).toEqual(PDFName.of('Mask'));
      expect(sMask.get('S')).toEqual(PDFName.of('Luminosity'));
      expect(sMask.get('BC')).toBeUndefined();
      const groupRef = sMask.get('G') as PDFRef;
      expect(groupRef).toBeInstanceOf(PDFRef);
      const groupStream = context.getObject(groupRef) as PDFStream;
      expect(groupStream.dict.get('Subtype')).toEqual(PDFName.of('Form'));
      expect((groupStream.dict.get('Group') as PDFDict).get('S')).toEqual(PDFName.of('Transparency'));
    });

    it('sets the backdrop color of a soft mask (BC)', () => {
      const gs = new ExtGState({ softMask: { ...luminosityMask(), backdrop: white } });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      const sMask = dict.get('SMask') as PDFDict;
      expect(sMask.get('BC')).toEqual(PDFArray.of([1]));
    });

    it('sets SMask to None to remove a soft mask', () => {
      const gs = new ExtGState({ softMask: 'none' });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('SMask')).toEqual(PDFName.of('None'));
    });

    it('deduplicates the group of a soft mask', () => {
      const group = maskGroup();
      const gs = new ExtGState({ softMask: { type: 'Luminosity', group } });

      const ref = gs.register(context);

      const dict = context.getObject(ref) as PDFDict;
      const sMask = dict.get('SMask') as PDFDict;
      expect(sMask.get('G')).toBe(context.registerResource(group));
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

function maskGroup(): PDFFormXObject {
  return new PDFFormXObject({
    bbox: [0, 0, 100, 100],
    group: { isolated: true, colorSpace: 'DeviceGray' },
    contentStream: new ContentStream().rect(0, 0, 100, 100).fill(),
  });
}

function luminosityMask(): SoftMaskOptions {
  return { type: 'Luminosity', group: maskGroup() };
}
