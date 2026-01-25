import { beforeEach, describe, expect, it } from 'vitest';

import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { createTestJpeg } from '../test-utils.ts';
import { DocumentBuilder } from './document-builder.ts';
import { PageBuilder } from './page-builder.ts';
import { PDFContext } from './pdf-context.ts';
import { PDFDocument } from './pdf-document.ts';
import { PDFImage } from './pdf-image.ts';
import { PDFPage } from './pdf-page.ts';

describe('PDFImage', () => {
  describe('fromJpeg', () => {
    it('parses dimensions from JPEG header', () => {
      const jpeg = createTestJpeg(640, 480);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.width).toBe(640);
      expect(image.height).toBe(480);
    });

    it('detects RGB color space for 3-component JPEG', () => {
      const jpeg = createTestJpeg(100, 100, 3);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.colorSpace).toBe('DeviceRGB');
    });

    it('detects grayscale color space for 1-component JPEG', () => {
      const jpeg = createTestJpeg(100, 100, 1);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.colorSpace).toBe('DeviceGray');
    });

    it('detects CMYK color space for 4-component JPEG', () => {
      const jpeg = createTestJpeg(100, 100, 4);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.colorSpace).toBe('DeviceCMYK');
    });

    it('extracts bits per component', () => {
      const jpeg = createTestJpeg(100, 100);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.bitsPerComponent).toBe(8);
    });

    it('throws for invalid JPEG (missing SOI)', () => {
      const invalidData = new Uint8Array([0x00, 0x00, 0x00]);

      expect(() => PDFImage.fromJpeg(invalidData)).toThrow('Invalid JPEG: missing SOI marker');
    });

    it('throws for truncated JPEG (no SOF marker)', () => {
      // Just SOI marker with no content
      const truncated = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

      expect(() => PDFImage.fromJpeg(truncated)).toThrow('Invalid JPEG: SOF marker not found');
    });
  });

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

    it('starts with image: prefix followed by dimensions and hex hash', () => {
      const jpeg = createTestJpeg(100, 100);

      const image = PDFImage.fromJpeg(jpeg);

      expect(image.key).toMatch(/^image:100x100-[\da-f]{8}$/);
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
});
