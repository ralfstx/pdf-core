import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import {
  createTestExif,
  createTestICCProfile,
  createTestJpeg,
  createTestJpegWithICC,
  createTestPng,
  createTestPngWithICC,
  PNG_COLOR_RGB,
  PNG_COLOR_RGBA,
} from '../test-utils.ts';
import { DocumentBuilder } from './document-builder.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { PageBuilder } from './page-builder.ts';
import { PDFContext } from './pdf-context.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFImage } from './pdf-image.ts';
import { PDFPage } from './pdf-page.ts';

describe('PDFImage', () => {
  describe('key', () => {
    it('generates unique key for different images', () => {
      const jpeg1 = createTestJpeg(100, 100);
      const jpeg2 = createTestJpeg(200, 150);

      const image1 = PDFImage.fromJpeg(jpeg1);
      const image2 = PDFImage.fromJpeg(jpeg2);

      expect(image1.key).not.toBe(image2.key);
    });

    it('generates same key for identical data', () => {
      const jpeg = createTestJpeg(100, 100);

      const image1 = PDFImage.fromJpeg(jpeg);
      const image2 = PDFImage.fromJpeg(jpeg);

      expect(image1.key).toBe(image2.key);
    });

    it('generates different keys for PNGs that differ only in transparency', () => {
      const opaque = createTestPng(10, 10, PNG_COLOR_RGBA, 8, undefined, 255);
      const transparent = createTestPng(10, 10, PNG_COLOR_RGBA, 8, undefined, 0);

      const image1 = PDFImage.fromPng(opaque);
      const image2 = PDFImage.fromPng(transparent);

      expect(image1.key).not.toBe(image2.key);
    });

    it('generates different keys for inverted and non-inverted CMYK images', () => {
      const jpeg = createTestJpeg(100, 100, 4);

      const image1 = PDFImage.fromJpeg(jpeg);
      const image2 = PDFImage.fromJpeg(jpeg, { invertCmyk: true });

      expect(image1.key).not.toBe(image2.key);
    });

    it('ignores `invertCmyk` for images that are not CMYK', () => {
      const jpeg = createTestJpeg(100, 100, 3);

      const image1 = PDFImage.fromJpeg(jpeg);
      const image2 = PDFImage.fromJpeg(jpeg, { invertCmyk: true });

      expect(image1.key).toBe(image2.key);
    });

    it('starts with image: prefix followed by dimensions, bit depth, and hex hash', () => {
      const jpeg = createTestJpeg(100, 100);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.key).toMatch(/^image:100x100x8-[\da-f]{8}$/);
    });
  });

  describe('register', () => {
    let context: PDFContext;

    beforeEach(() => {
      context = new PDFContext();
    });

    it('creates XObject stream', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const obj = context.getObject(ref);
      expect(obj).toBeInstanceOf(PDFStream);
    });

    it('sets Type to XObject', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Type')).toEqual(PDFName.of('XObject'));
    });

    it('sets Subtype to Image', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Subtype')).toEqual(PDFName.of('Image'));
    });

    it('sets Width and Height', () => {
      const jpeg = createTestJpeg(640, 480);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Width')).toEqual(PDFNumber.of(640));
      expect(stream.dict.get('Height')).toEqual(PDFNumber.of(480));
    });

    it('sets ColorSpace', () => {
      const jpeg = createTestJpeg(100, 100, 3);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('ColorSpace')).toEqual(PDFName.of('DeviceRGB'));
    });

    it('sets BitsPerComponent', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('BitsPerComponent')).toEqual(PDFNumber.of(8));
    });

    it('sets Filter to DCTDecode for JPEG', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Filter')).toEqual(PDFName.of('DCTDecode'));
    });

    it('contains the original image data', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.content).toEqual(jpeg);
    });

    it('sets Filter to FlateDecode for PNG', () => {
      const png = createTestPng(100, 100);
      const image = PDFImage.fromPng(png);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('Filter')).toEqual(PDFName.of('FlateDecode'));
    });

    it('sets DecodeParms for PNG', () => {
      const png = createTestPng(100, 100);
      const image = PDFImage.fromPng(png);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const decodeParms = stream.dict.get('DecodeParms') as PDFDict;
      expect(decodeParms).toBeInstanceOf(PDFDict);
      expect(decodeParms.get('Predictor')).toEqual(PDFNumber.of(15));
      expect(decodeParms.get('Columns')).toEqual(PDFNumber.of(100));
    });

    it('creates SMask for PNG with alpha channel', () => {
      const png = createTestPng(100, 100, PNG_COLOR_RGBA);
      const image = PDFImage.fromPng(png);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const sMaskRef = stream.dict.get('SMask') as PDFRef;
      expect(sMaskRef).toBeInstanceOf(PDFRef);

      const sMaskStream = context.getObject(sMaskRef) as PDFStream;
      expect(sMaskStream.dict.get('ColorSpace')).toEqual(PDFName.of('DeviceGray'));
    });

    it('does not create SMask for PNG without alpha', () => {
      const png = createTestPng(100, 100, PNG_COLOR_RGB);
      const image = PDFImage.fromPng(png);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('SMask')).toBeUndefined();
    });

    it('sets Decode array for CMYK JPEG with invertCmyk option', () => {
      const jpeg = createTestJpeg(100, 100, 4);
      const image = PDFImage.fromJpeg(jpeg, { invertCmyk: true });

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('ColorSpace')).toEqual(PDFName.of('DeviceCMYK'));
      expect(stream.dict.get('Decode')).toEqual(PDFArray.of([1, 0, 1, 0, 1, 0, 1, 0]));
    });

    it('does not set Decode array for CMYK JPEG without invertCmyk option', () => {
      const jpeg = createTestJpeg(100, 100, 4);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('ColorSpace')).toEqual(PDFName.of('DeviceCMYK'));
      expect(stream.dict.get('Decode')).toBeUndefined();
    });

    it('does not set Decode array for RGB JPEG even with invertCmyk option', () => {
      const jpeg = createTestJpeg(100, 100, 3);
      const image = PDFImage.fromJpeg(jpeg, { invertCmyk: true });

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      expect(stream.dict.get('ColorSpace')).toEqual(PDFName.of('DeviceRGB'));
      expect(stream.dict.get('Decode')).toBeUndefined();
    });
  });

  describe('page integration', () => {
    let docBuilder: DocumentBuilder;

    beforeEach(() => {
      const document = new PDFDocument();
      docBuilder = new DocumentBuilder(document);
    });

    it('registers image in page XObject resources', () => {
      const jpeg = createTestJpeg(100, 100);
      const image = PDFImage.fromJpeg(jpeg);
      const page = new PDFPage(200, 300);
      page.contentStream.drawImage(image);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const xObjectDict = resourcesDict.get('XObject') as PDFDict;
      expect(xObjectDict).toBeInstanceOf(PDFDict);
      expect(xObjectDict.get('Im1')).toBeInstanceOf(PDFRef);
    });

    it('deduplicates same image resources', () => {
      const jpeg = createTestJpeg(100, 100);
      const image1 = PDFImage.fromJpeg(jpeg);
      const image2 = PDFImage.fromJpeg(jpeg); // Same data
      const page = new PDFPage(200, 300);
      page.contentStream.drawImage(image1);
      page.contentStream.drawImage(image2);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const xObjectDict = resourcesDict.get('XObject') as PDFDict;
      // Should only have one entry since both images have the same data
      expect(xObjectDict.get('Im1')).toBeInstanceOf(PDFRef);
      expect(xObjectDict.get('Im2')).toBeUndefined();
    });

    it('creates multiple XObject entries for different images', () => {
      const jpeg1 = createTestJpeg(100, 100);
      const jpeg2 = createTestJpeg(200, 200);
      const image1 = PDFImage.fromJpeg(jpeg1);
      const image2 = PDFImage.fromJpeg(jpeg2);
      const page = new PDFPage(300, 400);
      page.contentStream.drawImage(image1);
      page.contentStream.drawImage(image2);

      const ref = new PageBuilder(page, docBuilder).build();

      const pageDict = docBuilder.context.getObject(ref) as PDFDict;
      const resourcesDict = pageDict.get('Resources') as PDFDict;
      const xObjectDict = resourcesDict.get('XObject') as PDFDict;
      expect(xObjectDict.get('Im1')).toBeInstanceOf(PDFRef);
      expect(xObjectDict.get('Im2')).toBeInstanceOf(PDFRef);
    });
  });

  describe('embedded ICC profile', () => {
    it('fromJpeg auto-detects ICC profile from image data', () => {
      const profile = createTestICCProfile(3);
      const jpeg = createTestJpegWithICC(100, 100, 3, profile);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.colorSpace).toBeInstanceOf(ICCColorSpace);
      expect((image.colorSpace as ICCColorSpace).numComponents).toBe(3);
    });

    it('fromPng auto-detects ICC profile from image data', () => {
      const profile = createTestICCProfile(3);
      const png = createTestPngWithICC(10, 10, PNG_COLOR_RGB, profile);

      const image = PDFImage.fromPng(png);

      expect(image.colorSpace).toBeInstanceOf(ICCColorSpace);
      expect((image.colorSpace as ICCColorSpace).numComponents).toBe(3);
    });

    it('explicit colorSpace option takes precedence over embedded profile', () => {
      const embeddedProfile = createTestICCProfile(3);
      const explicitProfile = new Uint8Array([1, 2, 3, 4, 5]);
      const explicitIcc = ICCColorSpace.of({ data: explicitProfile, numComponents: 3 });
      const jpeg = createTestJpegWithICC(100, 100, 3, embeddedProfile);

      const image = PDFImage.fromJpeg(jpeg, { colorSpace: explicitIcc });

      expect(image.colorSpace).toBe(explicitIcc);
    });

    it('fromJpeg uses device color space when no ICC profile is present', () => {
      const jpeg = createTestJpeg(100, 100, 3);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.colorSpace).toBe('DeviceRGB');
    });

    it('fromPng uses device color space when no ICC profile is present', () => {
      const png = createTestPng(10, 10, PNG_COLOR_RGB);

      const image = PDFImage.fromPng(png);

      expect(image.colorSpace).toBe('DeviceRGB');
    });

    it('fromJpeg ignores embedded profile when ignoreEmbeddedProfile is true', () => {
      const profile = createTestICCProfile(3);
      const jpeg = createTestJpegWithICC(100, 100, 3, profile);

      const image = PDFImage.fromJpeg(jpeg, { ignoreEmbeddedProfile: true });

      expect(image.colorSpace).toBe('DeviceRGB');
    });

    it('fromPng ignores embedded profile when ignoreEmbeddedProfile is true', () => {
      const profile = createTestICCProfile(3);
      const png = createTestPngWithICC(10, 10, PNG_COLOR_RGB, profile);

      const image = PDFImage.fromPng(png, { ignoreEmbeddedProfile: true });

      expect(image.colorSpace).toBe('DeviceRGB');
    });

    it('explicit colorSpace takes precedence even with ignoreEmbeddedProfile', () => {
      const embeddedProfile = createTestICCProfile(3);
      const explicitProfile = new Uint8Array([1, 2, 3, 4, 5]);
      const explicitIcc = ICCColorSpace.of({ data: explicitProfile, numComponents: 3 });
      const jpeg = createTestJpegWithICC(100, 100, 3, embeddedProfile);

      const image = PDFImage.fromJpeg(jpeg, { colorSpace: explicitIcc, ignoreEmbeddedProfile: true });

      expect(image.colorSpace).toBe(explicitIcc);
    });

    it('registers embedded ICC profile as ICCBased color space in PDF', () => {
      const context = new PDFContext();
      const profile = createTestICCProfile(3);
      const jpeg = createTestJpegWithICC(100, 100, 3, profile);
      const image = PDFImage.fromJpeg(jpeg);

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const csRef = stream.dict.get('ColorSpace') as PDFRef;
      expect(csRef).toBeInstanceOf(PDFRef);
      const csArray = context.getObject(csRef) as PDFArray;
      expect(csArray.at(0)).toEqual(PDFName.of('ICCBased'));
    });
  });

  describe('ICC color space', () => {
    const sampleProfile = new Uint8Array([1, 2, 3, 4, 5]);

    it('fromJpeg accepts ICC color space', () => {
      const jpeg = createTestJpeg(100, 100, 3);
      const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

      const image = PDFImage.fromJpeg(jpeg, { colorSpace: icc });

      expect(image.colorSpace).toBe(icc);
    });

    it('fromJpeg rejects ICC with mismatched components', () => {
      const jpeg = createTestJpeg(100, 100, 3);
      const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 4 });

      expect(() => PDFImage.fromJpeg(jpeg, { colorSpace: icc })).toThrow(
        'ICC profile has 4 components, but image has 3',
      );
    });

    it('fromPng accepts ICC color space', () => {
      const png = createTestPng(10, 10, PNG_COLOR_RGB);
      const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

      const image = PDFImage.fromPng(png, { colorSpace: icc });

      expect(image.colorSpace).toBe(icc);
    });

    it('register sets ColorSpace to ICCBased array ref', () => {
      const context = new PDFContext();
      const jpeg = createTestJpeg(100, 100, 3);
      const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });
      const image = PDFImage.fromJpeg(jpeg, { colorSpace: icc });

      const ref = image.register(context);

      const stream = context.getObject(ref) as PDFStream;
      const csRef = stream.dict.get('ColorSpace') as PDFRef;
      expect(csRef).toBeInstanceOf(PDFRef);
      const csArray = context.getObject(csRef) as PDFArray;
      expect(csArray.at(0)).toEqual(PDFName.of('ICCBased'));
      expect(csArray.at(1)).toBeInstanceOf(PDFRef);
    });

    it('includes ICC key in image key', () => {
      const jpeg = createTestJpeg(100, 100, 3);
      const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

      const image = PDFImage.fromJpeg(jpeg);
      const imageICC = PDFImage.fromJpeg(jpeg, { colorSpace: icc });

      expect(image.key).not.toBe(imageICC.key);
      expect(imageICC.key).toContain('icc:');
    });
  });

  describe('resolution', () => {
    it('returns resolution of JPEG', () => {
      const image = PDFImage.fromJpeg(createTestJpeg(100, 100, 3, { jfif: { unit: 1, x: 300, y: 150 } }));

      expect(image.resolution).toEqual({ x: 300, y: 150 });
    });

    it('returns resolution of PNG', () => {
      const image = PDFImage.fromPng(createTestPng(2, 2, PNG_COLOR_RGB, 8, { x: 10000, y: 10000, unit: 1 }));

      expect(image.resolution).toEqual({ x: 254, y: 254 });
    });

    it('is undefined for images without resolution', () => {
      expect(PDFImage.fromJpeg(createTestJpeg(100, 100)).resolution).toBeUndefined();
      expect(PDFImage.fromPng(createTestPng(2, 2)).resolution).toBeUndefined();
    });
  });

  describe('orientation', () => {
    it('returns EXIF orientation of JPEG without swapping axes', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [150, 1], resolutionUnit: 2, orientation: 6 });

      const image = PDFImage.fromJpeg(createTestJpeg(100, 50, 3, { exif }));

      expect(image.orientation).toBe(6);
      expect(image.width).toBe(100);
      expect(image.height).toBe(50);
      expect(image.resolution).toEqual({ x: 300, y: 150 });
    });

    it('defaults to 1', () => {
      expect(PDFImage.fromJpeg(createTestJpeg(100, 100)).orientation).toBe(1);
      expect(PDFImage.fromPng(createTestPng(2, 2)).orientation).toBe(1);
    });
  });
});
