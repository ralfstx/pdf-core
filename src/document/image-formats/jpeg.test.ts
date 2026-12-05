import { describe, expect, it } from 'vitest';

import { createTestExif, createTestICCProfile, createTestJpeg, createTestJpegWithICC } from '../../test-utils.ts';
import { parseJpeg } from './jpeg.ts';

describe('parseJpeg', () => {
  it('parses dimensions from JPEG header', () => {
    const jpeg = createTestJpeg(640, 480);

    const info = parseJpeg(jpeg);

    expect(info.width).toBe(640);
    expect(info.height).toBe(480);
  });

  it('detects 3 components for RGB JPEG', () => {
    const jpeg = createTestJpeg(100, 100, 3);

    const info = parseJpeg(jpeg);

    expect(info.numComponents).toBe(3);
  });

  it('detects 1 component for grayscale JPEG', () => {
    const jpeg = createTestJpeg(100, 100, 1);

    const info = parseJpeg(jpeg);

    expect(info.numComponents).toBe(1);
  });

  it('detects 4 components for CMYK JPEG', () => {
    const jpeg = createTestJpeg(100, 100, 4);

    const info = parseJpeg(jpeg);

    expect(info.numComponents).toBe(4);
  });

  it('extracts bits per component', () => {
    const jpeg = createTestJpeg(100, 100);

    const info = parseJpeg(jpeg);

    expect(info.bitsPerComponent).toBe(8);
  });

  it('throws for data shorter than 2 bytes', () => {
    const invalidData = new Uint8Array([0xff]);

    expect(() => parseJpeg(invalidData)).toThrow('Invalid JPEG: missing SOI marker');
  });

  it('throws for invalid JPEG (missing SOI marker)', () => {
    const invalidData = new Uint8Array([0x00, 0x00, 0x00]);

    expect(() => parseJpeg(invalidData)).toThrow('Invalid JPEG: missing SOI marker');
  });

  it('throws for truncated JPEG (no SOF marker)', () => {
    // Just SOI marker followed by EOI
    const truncated = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

    expect(() => parseJpeg(truncated)).toThrow('Invalid JPEG: SOF marker not found');
  });

  it('throws for JPEG truncated mid-segment', () => {
    // SOI followed by incomplete segment header
    const truncated = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);

    expect(() => parseJpeg(truncated)).toThrow('Invalid JPEG: unexpected end of data');
  });

  it('throws for JPEG with truncated SOF segment', () => {
    // SOI followed by SOF0 marker with insufficient data
    const truncated = new Uint8Array([
      0xff,
      0xd8, // SOI
      0xff,
      0xc0, // SOF0 marker
      0x00,
      0x08, // Segment length (8 bytes, but we need at least 8 bytes after length)
      0x08, // bits per component
      0x00, // incomplete height
    ]);

    expect(() => parseJpeg(truncated)).toThrow('Invalid JPEG: SOF segment too short');
  });

  it('skips padding 0xFF bytes before markers', () => {
    // Create a valid JPEG with padding bytes before a marker
    const jpeg = createTestJpeg(100, 100);
    // Insert extra 0xFF padding - this is valid per JPEG spec
    const withPadding = new Uint8Array(jpeg.length + 2);
    withPadding.set(jpeg.subarray(0, 2), 0); // SOI
    withPadding[2] = 0xff; // Extra padding
    withPadding[3] = 0xff; // Extra padding
    withPadding.set(jpeg.subarray(2), 4); // Rest of JPEG

    const info = parseJpeg(withPadding);

    expect(info.width).toBe(100);
    expect(info.height).toBe(100);
  });

  it('extracts ICC profile from APP2 marker', () => {
    const profile = createTestICCProfile(3);
    const jpeg = createTestJpegWithICC(100, 100, 3, profile);

    const info = parseJpeg(jpeg);

    expect(info.iccProfile).toEqual(profile);
  });

  it('returns no ICC profile for JPEG without APP2 marker', () => {
    const jpeg = createTestJpeg(100, 100);

    const info = parseJpeg(jpeg);

    expect(info.iccProfile).toBeUndefined();
  });

  it('extracts ICC profile for grayscale JPEG', () => {
    const profile = createTestICCProfile(1);
    const jpeg = createTestJpegWithICC(100, 100, 1, profile);

    const info = parseJpeg(jpeg);

    expect(info.iccProfile).toEqual(profile);
    expect(info.numComponents).toBe(1);
  });

  it('extracts ICC profile for CMYK JPEG', () => {
    const profile = createTestICCProfile(4);
    const jpeg = createTestJpegWithICC(100, 100, 4, profile);

    const info = parseJpeg(jpeg);

    expect(info.iccProfile).toEqual(profile);
    expect(info.numComponents).toBe(4);
  });

  it('throws for unsupported number of color components', () => {
    // Create a JPEG with 2 components (not supported)
    const jpeg = createTestJpeg(100, 100, 3);
    // Find and modify the component count in the SOF segment
    // SOF0 marker is 0xFF 0xC0, followed by length, then precision, height, width, then component count
    for (let i = 0; i < jpeg.length - 1; i++) {
      if (jpeg[i] === 0xff && jpeg[i + 1] === 0xc0) {
        // Component count is at offset 7 from the marker (after length[2], precision[1], height[2], width[2])
        jpeg[i + 9] = 2; // Change to 2 components
        break;
      }
    }

    expect(() => parseJpeg(jpeg)).toThrow('Unsupported JPEG color components: 2');
  });

  describe('resolution', () => {
    it('reads JFIF density in dpi', () => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 1, x: 300, y: 150 } });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 300, y: 150 });
    });

    it('converts JFIF density in dots per cm', () => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 2, x: 100, y: 50 } });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 254, y: 127 });
    });

    it('rounds JFIF density in dots per cm to whole dpi', () => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 2, x: 40, y: 118 } });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 102, y: 300 });
    });

    it('ignores JFIF density with unit 0', () => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 0, x: 300, y: 300 } });

      expect(parseJpeg(jpeg).resolution).toBeUndefined();
    });

    it.each([
      ['big-endian', false],
      ['little-endian', true],
    ])('reads %s EXIF resolution', (_, littleEndian) => {
      const exif = createTestExif({ littleEndian, xResolution: [300, 1], yResolution: [150, 1], resolutionUnit: 2 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 300, y: 150 });
    });

    it('converts EXIF resolution in centimeters', () => {
      const exif = createTestExif({ xResolution: [100, 1], yResolution: [100, 1], resolutionUnit: 3 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 254, y: 254 });
    });

    it('rounds EXIF resolution in centimeters to whole dpi', () => {
      const exif = createTestExif({ xResolution: [2835, 100], yResolution: [40, 1], resolutionUnit: 3 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 72, y: 102 });
    });

    it('does not round EXIF resolution in inches', () => {
      const exif = createTestExif({ xResolution: [145, 2], yResolution: [145, 2], resolutionUnit: 2 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 72.5, y: 72.5 });
    });

    it('treats EXIF resolution without unit as inches', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1] });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 300, y: 300 });
    });

    it('ignores EXIF resolution with unit 1', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], resolutionUnit: 1 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null, exif });

      expect(parseJpeg(jpeg).resolution).toBeUndefined();
    });

    it('prefers JFIF over EXIF when JFIF unit is set', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], resolutionUnit: 2 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 1, x: 72, y: 72 }, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 72, y: 72 });
    });

    it('falls back to EXIF when JFIF unit is 0', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], resolutionUnit: 2 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 0, x: 1, y: 1 }, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 300, y: 300 });
    });

    it('falls back to EXIF when JFIF density is implausible', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], resolutionUnit: 2 });
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 1, x: 1, y: 1 }, exif });

      expect(parseJpeg(jpeg).resolution).toEqual({ x: 300, y: 300 });
    });

    it.each([
      [0, 0],
      [9, 9],
      [10001, 10001],
      [300, 9],
    ])('ignores implausible resolution %d x %d', (x, y) => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: { unit: 1, x, y } });

      expect(parseJpeg(jpeg).resolution).toBeUndefined();
    });

    it('is undefined without metadata', () => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null });

      expect(parseJpeg(jpeg).resolution).toBeUndefined();
    });
  });

  describe('orientation', () => {
    it.each([6, 8])('reads EXIF orientation %d', (orientation) => {
      const jpeg = createTestJpeg(100, 50, 3, { exif: createTestExif({ orientation }) });

      const info = parseJpeg(jpeg);

      expect(info.orientation).toBe(orientation);
      expect(info.width).toBe(100);
      expect(info.height).toBe(50);
    });

    it('defaults to 1 without metadata', () => {
      const jpeg = createTestJpeg(100, 100, 3, { jfif: null });

      expect(parseJpeg(jpeg).orientation).toBe(1);
    });
  });

  describe('broken EXIF', () => {
    it('falls back to no resolution and orientation 1', () => {
      const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], orientation: 6 });
      const jpeg = createTestJpeg(100, 100, 3, { exif: exif.subarray(0, 20) });

      const info = parseJpeg(jpeg);

      expect(info.resolution).toBeUndefined();
      expect(info.orientation).toBe(1);
      expect(info.width).toBe(100);
    });

    it('ignores EXIF segment without TIFF data', () => {
      const jpeg = createTestJpeg(100, 100, 3, { exif: new Uint8Array() });

      const info = parseJpeg(jpeg);

      expect(info.resolution).toBeUndefined();
      expect(info.orientation).toBe(1);
    });
  });
});
