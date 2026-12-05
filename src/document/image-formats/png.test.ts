import { describe, expect, it } from 'vitest';

import {
  createTestICCProfile,
  createTestPng,
  createTestPngWithICC,
  PNG_COLOR_GRAYSCALE,
  PNG_COLOR_GRAYSCALE_ALPHA,
  PNG_COLOR_PALETTE,
  PNG_COLOR_RGB,
  PNG_COLOR_RGBA,
} from '../../test-utils.ts';
import { parsePng } from './png.ts';

describe('parsePng', () => {
  describe('dimensions and metadata', () => {
    it('parses dimensions from PNG header', () => {
      const png = createTestPng(640, 480);

      const info = parsePng(png);

      expect(info.width).toBe(640);
      expect(info.height).toBe(480);
    });

    it('extracts bits per component for 8-bit', () => {
      const png = createTestPng(100, 100, PNG_COLOR_RGB, 8);

      const info = parsePng(png);

      expect(info.bitsPerComponent).toBe(8);
    });

    it('extracts bits per component for 16-bit', () => {
      const png = createTestPng(100, 100, PNG_COLOR_RGB, 16);

      const info = parsePng(png);

      expect(info.bitsPerComponent).toBe(16);
    });
  });

  describe('color types', () => {
    it('detects 1 component for grayscale', () => {
      const png = createTestPng(100, 100, PNG_COLOR_GRAYSCALE);

      const info = parsePng(png);

      expect(info.numComponents).toBe(1);
    });

    it('detects 3 components for RGB', () => {
      const png = createTestPng(100, 100, PNG_COLOR_RGB);

      const info = parsePng(png);

      expect(info.numComponents).toBe(3);
    });

    it('converts palette PNG to 3 components', () => {
      const png = createTestPng(100, 100, PNG_COLOR_PALETTE);

      const info = parsePng(png);

      expect(info.numComponents).toBe(3);
    });

    it('handles grayscale with alpha', () => {
      const png = createTestPng(100, 100, PNG_COLOR_GRAYSCALE_ALPHA);

      const info = parsePng(png);

      expect(info.numComponents).toBe(1);
      expect(info.alphaData).toBeDefined();
    });

    it('handles RGBA PNG', () => {
      const png = createTestPng(100, 100, PNG_COLOR_RGBA);

      const info = parsePng(png);

      expect(info.numComponents).toBe(3);
      expect(info.alphaData).toBeDefined();
    });
  });

  describe('alpha channel', () => {
    it('separates alpha channel for RGBA', () => {
      const png = createTestPng(10, 10, PNG_COLOR_RGBA);

      const info = parsePng(png);

      expect(info.alphaData).toBeDefined();
      expect(info.alphaData!.length).toBeGreaterThan(0);
    });

    it('separates alpha channel for grayscale with alpha', () => {
      const png = createTestPng(10, 10, PNG_COLOR_GRAYSCALE_ALPHA);

      const info = parsePng(png);

      expect(info.alphaData).toBeDefined();
      expect(info.alphaData!.length).toBeGreaterThan(0);
    });

    it('does not include alpha for RGB without alpha', () => {
      const png = createTestPng(10, 10, PNG_COLOR_RGB);

      const info = parsePng(png);

      expect(info.alphaData).toBeUndefined();
    });

    it('does not include alpha for grayscale without alpha', () => {
      const png = createTestPng(10, 10, PNG_COLOR_GRAYSCALE);

      const info = parsePng(png);

      expect(info.alphaData).toBeUndefined();
    });
  });

  describe('ICC profile', () => {
    it('extracts ICC profile from iCCP chunk', () => {
      const profile = createTestICCProfile(3);
      const png = createTestPngWithICC(10, 10, PNG_COLOR_RGB, profile);

      const info = parsePng(png);

      expect(info.iccProfile).toEqual(profile);
    });

    it('returns no ICC profile for PNG without iCCP chunk', () => {
      const png = createTestPng(10, 10, PNG_COLOR_RGB);

      const info = parsePng(png);

      expect(info.iccProfile).toBeUndefined();
    });

    it('extracts ICC profile for grayscale PNG', () => {
      const profile = createTestICCProfile(1);
      const png = createTestPngWithICC(10, 10, PNG_COLOR_GRAYSCALE, profile);

      const info = parsePng(png);

      expect(info.iccProfile).toEqual(profile);
      expect(info.numComponents).toBe(1);
    });
  });

  describe('error handling', () => {
    it('throws for file shorter than signature', () => {
      const short = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

      expect(() => parsePng(short)).toThrow('Invalid PNG: file too short');
    });

    it('throws for invalid PNG signature', () => {
      const invalidData = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);

      expect(() => parsePng(invalidData)).toThrow('Invalid PNG: missing signature');
    });

    it('throws for PNG with only signature (no chunks)', () => {
      const signatureOnly = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

      expect(() => parsePng(signatureOnly)).toThrow('Invalid PNG');
    });

    it('throws for PNG without IHDR chunk', () => {
      // Valid signature followed by IEND chunk (missing required IHDR)
      const noIhdr = new Uint8Array([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a, // PNG signature
        0x00,
        0x00,
        0x00,
        0x00, // IEND length (0)
        0x49,
        0x45,
        0x4e,
        0x44, // 'IEND'
        0xae,
        0x42,
        0x60,
        0x82, // IEND CRC
      ]);

      expect(() => parsePng(noIhdr)).toThrow('Invalid PNG: IHDR chunk not found');
    });

    it('throws for PNG with truncated chunk header', () => {
      // Valid signature followed by incomplete chunk header
      const truncated = new Uint8Array([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a, // PNG signature
        0x00,
        0x00,
        0x00, // Incomplete length
      ]);

      expect(() => parsePng(truncated)).toThrow('Invalid PNG: unexpected end of data');
    });

    it('throws for PNG with chunk extending beyond file', () => {
      // Valid signature followed by chunk claiming more data than available
      const badChunk = new Uint8Array([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a, // PNG signature
        0x00,
        0x00,
        0x00,
        0xff, // Length: 255 bytes (more than available)
        0x49,
        0x48,
        0x44,
        0x52, // 'IHDR'
        // No actual data
      ]);

      expect(() => parsePng(badChunk)).toThrow('Invalid PNG: chunk extends beyond file');
    });

    it('throws for PNG with IHDR too short', () => {
      // Valid signature followed by IHDR with insufficient data
      const shortIhdr = new Uint8Array([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a, // PNG signature
        0x00,
        0x00,
        0x00,
        0x08, // Length: 8 bytes (should be at least 13)
        0x49,
        0x48,
        0x44,
        0x52, // 'IHDR'
        0x00,
        0x00,
        0x00,
        0x10, // Width (incomplete IHDR)
        0x00,
        0x00,
        0x00,
        0x10, // Height (but missing rest)
        0x00,
        0x00,
        0x00,
        0x00, // Fake CRC
      ]);

      expect(() => parsePng(shortIhdr)).toThrow('Invalid PNG: IHDR chunk too short');
    });

    it('throws for interlaced PNG', () => {
      // Create a valid PNG but with interlace method set to 1 (Adam7)
      const png = createTestPng(10, 10, PNG_COLOR_RGB);
      // IHDR is right after the signature (8 bytes), chunk length (4) and type (4)
      // Interlace method is byte 12 of IHDR data (offset 8 + 4 + 4 + 12 = 28)
      png[28] = 1; // Set interlace method to Adam7

      expect(() => parsePng(png)).toThrow('Unsupported PNG: interlaced images are not supported');
    });
  });

  describe('resolution', () => {
    it('converts pHYs pixels per meter to whole dpi', () => {
      const png = createTestPng(2, 2, PNG_COLOR_RGB, 8, { x: 11811, y: 2835, unit: 1 });

      expect(parsePng(png).resolution).toEqual({ x: 300, y: 72 });
    });

    it('ignores pHYs with unit 0', () => {
      const png = createTestPng(2, 2, PNG_COLOR_RGB, 8, { x: 11811, y: 11811, unit: 0 });

      expect(parsePng(png).resolution).toBeUndefined();
    });

    it('ignores implausible pHYs values', () => {
      const png = createTestPng(2, 2, PNG_COLOR_RGB, 8, { x: 1, y: 1, unit: 1 });

      expect(parsePng(png).resolution).toBeUndefined();
    });

    it('is undefined without pHYs chunk', () => {
      expect(parsePng(createTestPng(2, 2)).resolution).toBeUndefined();
    });
  });
});
