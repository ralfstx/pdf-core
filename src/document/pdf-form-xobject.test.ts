import { inflate } from 'pako';
import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFBool } from '../core/pdf-bool.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { PDFStream } from '../core/pdf-stream.ts';
import { createTestJpeg } from '../test-utils.ts';
import type { Color } from './colors.ts';
import { ContentStream } from './content-stream.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { PDFContext } from './pdf-context.ts';
import type { TransparencyGroupOptions } from './pdf-form-xobject.ts';
import { PDFFormXObject } from './pdf-form-xobject.ts';
import { PDFImage } from './pdf-image.ts';
import { PDFShading } from './pdf-shading.ts';
import { PDFShadingPattern } from './pdf-shading-pattern.ts';

const red: Color = { colorSpace: 'DeviceRGB', components: [1, 0, 0] };
const blue: Color = { colorSpace: 'DeviceRGB', components: [0, 0, 1] };

describe('PDFFormXObject', () => {
  describe('key', () => {
    it('starts with form: prefix', () => {
      const form = createForm();

      expect(form.key).toMatch(/^form:/);
    });

    it('is stable for equal options and content', () => {
      expect(createForm().key).toBe(createForm().key);
    });

    it('differs for different bbox, matrix, and content', () => {
      const base = createForm();
      const otherBBox = new PDFFormXObject({ bbox: [0, 0, 50, 50], contentStream: rectContent() });
      const otherMatrix = new PDFFormXObject({
        bbox: [0, 0, 100, 100],
        matrix: [2, 0, 0, 2, 0, 0],
        contentStream: rectContent(),
      });
      const otherContent = new PDFFormXObject({
        bbox: [0, 0, 100, 100],
        contentStream: new ContentStream().rect(5, 5, 20, 20).stroke(),
      });

      expect(otherBBox.key).not.toBe(base.key);
      expect(otherMatrix.key).not.toBe(base.key);
      expect(otherContent.key).not.toBe(base.key);
    });

    it('differs for same instructions with different resources', () => {
      const form1 = new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream: imageContent(createImage(100, 80)) });
      const form2 = new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream: imageContent(createImage(200, 150)) });

      expect(form1.key).not.toBe(form2.key);
    });

    it('is not affected by mutation of the original options', () => {
      const bbox: [number, number, number, number] = [0, 0, 100, 100];
      const group: TransparencyGroupOptions = { isolated: true };
      const form = new PDFFormXObject({ bbox, group, contentStream: rectContent() });
      const originalKey = form.key;

      bbox[2] = 50;
      group.isolated = false;

      expect(form.key).toBe(originalKey);
    });

    it('differs for different group options', () => {
      const plain = createForm();
      const group = createGroupForm({});
      const isolated = createGroupForm({ isolated: true });
      const knockout = createGroupForm({ knockout: true });
      const gray = createGroupForm({ colorSpace: 'DeviceGray' });
      const rgb = createGroupForm({ colorSpace: 'DeviceRGB' });

      const keys = [plain, group, isolated, knockout, gray, rgb].map((form) => form.key);

      expect(new Set(keys).size).toBe(keys.length);
    });
  });

  describe('group', () => {
    it('returns undefined when the form is not a transparency group', () => {
      expect(createForm().group).toBeUndefined();
    });

    it('exposes the group attributes', () => {
      const form = createGroupForm({ isolated: true, colorSpace: 'DeviceGray' });

      expect(form.group).toEqual({ isolated: true, colorSpace: 'DeviceGray' });
    });
  });

  describe('register', () => {
    let context: PDFContext;

    beforeEach(() => {
      context = new PDFContext();
    });

    it('creates a form XObject stream with BBox and compressed content', () => {
      const form = createForm();

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Type')).toEqual(PDFName.of('XObject'));
      expect(stream.dict.get('Subtype')).toEqual(PDFName.of('Form'));
      expect(stream.dict.get('BBox')).toEqual(PDFArray.of([0, 0, 100, 100]));
      expect(stream.dict.get('Filter')).toEqual(PDFName.of('FlateDecode'));
      const content = new TextDecoder().decode(inflate(stream.content));
      expect(content).toBe('10 10 30 30 re\nf\n');
    });

    it('omits Matrix, Group, and Resources when not needed', () => {
      const form = createForm();

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Matrix')).toBeUndefined();
      expect(stream.dict.get('Group')).toBeUndefined();
      expect(stream.dict.get('Resources')).toBeUndefined();
    });

    it('marks the form as a transparency group', () => {
      const form = createGroupForm({});

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const group = stream.dict.get('Group') as PDFDict;
      expect(group.get('Type')).toEqual(PDFName.of('Group'));
      expect(group.get('S')).toEqual(PDFName.of('Transparency'));
      expect(group.keys()).toEqual(['Type', 'S']);
    });

    it('includes the isolated, knockout, and color space attributes', () => {
      const form = createGroupForm({ isolated: true, knockout: false, colorSpace: 'DeviceGray' });

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const group = stream.dict.get('Group') as PDFDict;
      expect(group.get('I')).toEqual(PDFBool.of(true));
      expect(group.get('K')).toEqual(PDFBool.of(false));
      expect(group.get('CS')).toEqual(PDFName.of('DeviceGray'));
    });

    it('registers an ICC-based group color space as a reference', () => {
      const colorSpace = ICCColorSpace.of({ data: new Uint8Array([1, 2, 3]), numComponents: 3 });
      const form = createGroupForm({ colorSpace });

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const group = stream.dict.get('Group') as PDFDict;
      const colorSpaceRef = group.get('CS') as PDFRef;
      expect(colorSpaceRef).toBeInstanceOf(PDFRef);
      expect(context.getObject(colorSpaceRef)).toBeInstanceOf(PDFArray);
    });

    it('includes the matrix when given', () => {
      const form = new PDFFormXObject({
        bbox: [0, 0, 100, 100],
        matrix: [2, 0, 0, 2, 10, 20],
        contentStream: rectContent(),
      });

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Matrix')).toEqual(PDFArray.of([2, 0, 0, 2, 10, 20]));
    });

    it('builds a resource dictionary for referenced resources', () => {
      const contentStream = new ContentStream();
      contentStream.drawImage(createImage(100, 80));
      contentStream
        .setFillPattern(
          new PDFShadingPattern({
            shading: PDFShading.axial({
              coords: [0, 0, 100, 0],
              stops: [
                { offset: 0, color: red },
                { offset: 1, color: blue },
              ],
            }),
          }),
        )
        .rect(0, 0, 100, 100)
        .fill();
      const form = new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream });

      const ref = form.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const resources = stream.dict.get('Resources') as PDFDict;
      const xObjects = resources.get('XObject') as PDFDict;
      expect(xObjects.get('Im1')).toBeInstanceOf(PDFRef);
      const patterns = resources.get('Pattern') as PDFDict;
      expect(patterns.get('P1')).toBeInstanceOf(PDFRef);
      const content = new TextDecoder().decode(inflate(stream.content));
      expect(content).toContain('/Im1 Do\n');
      expect(content).toContain('/P1 scn\n');
    });

    it('is deduplicated by the context when registered twice', () => {
      const form = createForm();

      const ref1 = context.registerResource(form);
      const ref2 = context.registerResource(form);

      expect(ref1).toBe(ref2);
    });

    it('throws for a form that references itself', () => {
      const contentStream = new ContentStream();
      const form = new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream });
      contentStream.drawXObject(form);

      expect(() => form.register(context)).toThrow(new Error('Form XObject must not reference itself'));
    });

    it('registers nested form XObjects', () => {
      const inner = createForm();
      const outerContent = new ContentStream();
      outerContent.drawXObject(inner);
      const outer = new PDFFormXObject({ bbox: [0, 0, 200, 200], contentStream: outerContent });

      const ref = outer.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const resources = stream.dict.get('Resources') as PDFDict;
      const xObjects = resources.get('XObject') as PDFDict;
      const innerRef = xObjects.get('Fm1') as PDFRef;
      const innerStream = context.getObject(innerRef) as PDFStream;
      expect(innerStream.dict.get('Subtype')).toEqual(PDFName.of('Form'));
    });
  });
});

function rectContent(): ContentStream {
  return new ContentStream().rect(10, 10, 30, 30).fill();
}

function imageContent(image: PDFImage): ContentStream {
  return new ContentStream().drawImage(image);
}

function createImage(width: number, height: number): PDFImage {
  return PDFImage.fromJpeg(createTestJpeg(width, height));
}

function createForm(): PDFFormXObject {
  return new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream: rectContent() });
}

function createGroupForm(group: TransparencyGroupOptions): PDFFormXObject {
  return new PDFFormXObject({ bbox: [0, 0, 100, 100], group, contentStream: rectContent() });
}
