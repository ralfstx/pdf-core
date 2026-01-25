import { vi } from 'vitest';

import { PDFRef } from './core/pdf-ref.ts';
import type { FontStyle } from './font/pdf-font.ts';
import { PDFFont } from './font/pdf-font.ts';

export class MockFont extends PDFFont {
  override readonly key: string;
  override readonly fontName: string;
  override readonly familyName: string;
  override readonly style: FontStyle;
  override readonly weight: number;
  override readonly ascent: number;
  override readonly descent: number;
  override readonly lineGap: number;

  override register = vi.fn(() => PDFRef.of(1));
  override shapeText = vi.fn(() => []);

  constructor(key: string) {
    super();
    this.key = key;
    this.fontName = 'MockFont';
    this.familyName = 'MockFamily';
    this.style = 'normal';
    this.weight = 400;
    this.ascent = 800;
    this.descent = -200;
    this.lineGap = 0;
  }
}

/**
 * Creates minimal JPEG data with the specified dimensions and color
 * components for testing header parsing.
 *
 * Note: This does not include DHT (Huffman tables) or DQT (quantization
 * tables), so it cannot be decoded as an actual image.
 */
export function createTestJpeg(width: number, height: number, components: 1 | 3 | 4 = 3): Uint8Array {
  const bytes: number[] = [];

  // SOI (Start of Image)
  bytes.push(0xff, 0xd8);

  // APP0 (JFIF marker) - optional but common
  bytes.push(0xff, 0xe0); // APP0 marker
  bytes.push(0x00, 0x10); // Length (16 bytes)
  bytes.push(0x4a, 0x46, 0x49, 0x46, 0x00); // "JFIF\0"
  bytes.push(0x01, 0x01); // Version 1.1
  bytes.push(0x00); // Aspect ratio units (0 = no units)
  bytes.push(0x00, 0x01); // X density
  bytes.push(0x00, 0x01); // Y density
  bytes.push(0x00, 0x00); // Thumbnail dimensions

  // SOF0 (Start of Frame - Baseline DCT)
  bytes.push(0xff, 0xc0); // SOF0 marker
  const sofLength = 8 + components * 3;
  bytes.push((sofLength >> 8) & 0xff, sofLength & 0xff); // Length
  bytes.push(0x08); // Bits per component (8)
  bytes.push((height >> 8) & 0xff, height & 0xff); // Height
  bytes.push((width >> 8) & 0xff, width & 0xff); // Width
  bytes.push(components); // Number of components

  // Component specifications
  for (let i = 1; i <= components; i++) {
    bytes.push(i); // Component ID
    bytes.push(0x11); // Sampling factors (1x1)
    bytes.push(0x00); // Quantization table selector
  }

  // EOI (End of Image)
  bytes.push(0xff, 0xd9);

  return new Uint8Array(bytes);
}
