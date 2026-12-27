import { deflate } from 'pako';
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
  override readonly capHeight: number;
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
    this.capHeight = 700;
    this.lineGap = 0;
  }
}

export type TestJpegMetadata = {
  /** JFIF density, defaults to unit 0 (aspect ratio only). `null` omits the JFIF segment. */
  jfif?: { unit: number; x: number; y: number } | null;
  /** EXIF data (TIFF structure) to embed in an APP1 segment, see `createTestExif`. */
  exif?: Uint8Array;
};

/**
 * Creates minimal JPEG data with the specified dimensions and color
 * components for testing header parsing.
 *
 * Note: This does not include DHT (Huffman tables) or DQT (quantization
 * tables), so it cannot be decoded as an actual image.
 */
export function createTestJpeg(
  width: number,
  height: number,
  components: 1 | 3 | 4 = 3,
  metadata?: TestJpegMetadata,
): Uint8Array {
  const bytes: number[] = [];

  // SOI (Start of Image)
  bytes.push(0xff, 0xd8);

  // APP0 (JFIF marker) - optional but common
  const jfif = metadata?.jfif === undefined ? { unit: 0, x: 1, y: 1 } : metadata.jfif;
  if (jfif) {
    bytes.push(0xff, 0xe0); // APP0 marker
    bytes.push(0x00, 0x10); // Length (16 bytes)
    bytes.push(0x4a, 0x46, 0x49, 0x46, 0x00); // "JFIF\0"
    bytes.push(0x01, 0x01); // Version 1.1
    bytes.push(jfif.unit); // Density units (0 = aspect ratio only, 1 = dpi, 2 = dots per cm)
    bytes.push((jfif.x >> 8) & 0xff, jfif.x & 0xff); // X density
    bytes.push((jfif.y >> 8) & 0xff, jfif.y & 0xff); // Y density
    bytes.push(0x00, 0x00); // Thumbnail dimensions
  }

  // APP1 (EXIF)
  if (metadata?.exif) {
    const length = 2 + 6 + metadata.exif.length;
    bytes.push(0xff, 0xe1); // APP1 marker
    bytes.push((length >> 8) & 0xff, length & 0xff);
    bytes.push(0x45, 0x78, 0x69, 0x66, 0x00, 0x00); // "Exif\0\0"
    bytes.push(...metadata.exif);
  }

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

export type TestExifOptions = {
  littleEndian?: boolean;
  /** Resolution values as [numerator, denominator]. */
  xResolution?: [number, number];
  yResolution?: [number, number];
  resolutionUnit?: number;
  orientation?: number;
};

/**
 * Creates EXIF data, i.e. a TIFF structure with a single IFD that
 * contains the given tags, for use with `createTestJpeg`.
 */
export function createTestExif(options: TestExifOptions = {}): Uint8Array {
  const littleEndian = options.littleEndian ?? false;
  const rationals = [
    { tag: 0x011a, value: options.xResolution },
    { tag: 0x011b, value: options.yResolution },
  ].filter((r): r is { tag: number; value: [number, number] } => r.value !== undefined);
  const shorts = [
    { tag: 0x0112, value: options.orientation },
    { tag: 0x0128, value: options.resolutionUnit },
  ].filter((s): s is { tag: number; value: number } => s.value !== undefined);

  const entryCount = rationals.length + shorts.length;
  const ifdOffset = 8;
  const dataOffset = ifdOffset + 2 + entryCount * 12 + 4;
  const view = new DataView(new ArrayBuffer(dataOffset + rationals.length * 8));

  view.setUint16(0, littleEndian ? 0x4949 : 0x4d4d);
  view.setUint16(2, 42, littleEndian);
  view.setUint32(4, ifdOffset, littleEndian);
  view.setUint16(ifdOffset, entryCount, littleEndian);

  let entry = ifdOffset + 2;
  for (const { tag, value } of shorts) {
    view.setUint16(entry, tag, littleEndian);
    view.setUint16(entry + 2, 3, littleEndian); // SHORT
    view.setUint32(entry + 4, 1, littleEndian);
    view.setUint16(entry + 8, value, littleEndian);
    entry += 12;
  }
  rationals.forEach(({ tag, value }, i) => {
    const valueOffset = dataOffset + i * 8;
    view.setUint16(entry, tag, littleEndian);
    view.setUint16(entry + 2, 5, littleEndian); // RATIONAL
    view.setUint32(entry + 4, 1, littleEndian);
    view.setUint32(entry + 8, valueOffset, littleEndian);
    view.setUint32(valueOffset, value[0], littleEndian);
    view.setUint32(valueOffset + 4, value[1], littleEndian);
    entry += 12;
  });

  return new Uint8Array(view.buffer);
}

/**
 * Creates a fake ICC profile with a recognizable byte pattern for testing.
 * This is not a valid ICC profile, but serves to verify that the raw bytes
 * are correctly extracted and passed through.
 */
export function createTestICCProfile(numComponents: 1 | 3 | 4 = 3): Uint8Array {
  // A minimal recognizable pattern: header bytes + component marker
  const profile = new Uint8Array(128);
  // ICC profile header signature at offset 36-39: 'acsp'
  profile[36] = 0x61; // 'a'
  profile[37] = 0x63; // 'c'
  profile[38] = 0x73; // 's'
  profile[39] = 0x70; // 'p'
  // Store numComponents at a known offset for test verification
  profile[16] = numComponents;
  // Fill rest with a recognizable pattern
  for (let i = 0; i < 16; i++) {
    profile[i] = i + 1;
  }
  return profile;
}

/**
 * Creates minimal JPEG data with an embedded ICC profile in APP2 markers.
 */
export function createTestJpegWithICC(
  width: number,
  height: number,
  components: 1 | 3 | 4 = 3,
  iccProfile?: Uint8Array,
): Uint8Array {
  const profile = iccProfile ?? createTestICCProfile(components);
  const bytes: number[] = [];

  // SOI (Start of Image)
  bytes.push(0xff, 0xd8);

  // APP2 marker with ICC profile
  // Signature: "ICC_PROFILE\0" (12 bytes) + seq number (1) + total (1) + profile data
  const iccSignature = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00];
  const segmentDataLength = iccSignature.length + 2 + profile.length; // signature + seq + count + profile
  const segmentLength = segmentDataLength + 2; // + 2 for length field itself
  bytes.push(0xff, 0xe2); // APP2 marker
  bytes.push((segmentLength >> 8) & 0xff, segmentLength & 0xff);
  bytes.push(...iccSignature);
  bytes.push(1); // Sequence number (1-based)
  bytes.push(1); // Total number of segments
  for (let i = 0; i < profile.length; i++) {
    bytes.push(profile[i]);
  }

  // SOF0 (Start of Frame - Baseline DCT)
  bytes.push(0xff, 0xc0);
  const sofLength = 8 + components * 3;
  bytes.push((sofLength >> 8) & 0xff, sofLength & 0xff);
  bytes.push(0x08); // Bits per component (8)
  bytes.push((height >> 8) & 0xff, height & 0xff);
  bytes.push((width >> 8) & 0xff, width & 0xff);
  bytes.push(components);

  for (let i = 1; i <= components; i++) {
    bytes.push(i);
    bytes.push(0x11);
    bytes.push(0x00);
  }

  // EOI (End of Image)
  bytes.push(0xff, 0xd9);

  return new Uint8Array(bytes);
}

/**
 * Creates minimal PNG data with an embedded ICC profile in an iCCP chunk.
 */
export function createTestPngWithICC(
  width: number,
  height: number,
  colorType: PngColorType = PNG_COLOR_RGB,
  iccProfile?: Uint8Array,
): Uint8Array {
  const numComponents = colorType === PNG_COLOR_GRAYSCALE || colorType === PNG_COLOR_GRAYSCALE_ALPHA ? 1 : 3;
  const profile = iccProfile ?? createTestICCProfile(numComponents);
  const chunks: Uint8Array[] = [];

  // PNG signature
  chunks.push(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

  // IHDR chunk
  chunks.push(createIHDRChunk(width, height, 8, colorType));

  // iCCP chunk: profile name (null-terminated) + compression method + zlib-compressed profile
  const profileName = new Uint8Array([0x70, 0x00]); // "p\0" (1-char name + null terminator)
  const compressionMethod = new Uint8Array([0x00]); // deflate
  const compressedProfile = deflate(profile);
  const iccpData = new Uint8Array(profileName.length + compressionMethod.length + compressedProfile.length);
  iccpData.set(profileName, 0);
  iccpData.set(compressionMethod, profileName.length);
  iccpData.set(compressedProfile, profileName.length + compressionMethod.length);
  chunks.push(createChunk('iCCP', iccpData));

  // PLTE chunk (required for palette color type)
  if (colorType === PNG_COLOR_PALETTE) {
    chunks.push(createPLTEChunk());
  }

  // IDAT chunk
  chunks.push(createIDATChunk(width, height, colorType, 8));

  // IEND chunk
  chunks.push(createIENDChunk());

  return concatenateChunks(chunks);
}

/** PNG color type constants */
export const PNG_COLOR_GRAYSCALE = 0;
export const PNG_COLOR_RGB = 2;
export const PNG_COLOR_PALETTE = 3;
export const PNG_COLOR_GRAYSCALE_ALPHA = 4;
export const PNG_COLOR_RGBA = 6;

export type PngColorType = 0 | 2 | 3 | 4 | 6;

/**
 * Creates minimal PNG data with the specified dimensions and color type
 * for testing PNG parsing.
 *
 * The generated PNG contains valid pixel data (a simple gradient pattern)
 * that can be properly decompressed and processed.
 */
export function createTestPng(
  width: number,
  height: number,
  colorType: PngColorType = PNG_COLOR_RGB,
  bitDepth: 8 | 16 = 8,
  phys?: { x: number; y: number; unit: number },
  alpha = 255,
): Uint8Array {
  const chunks: Uint8Array[] = [];

  // PNG signature
  chunks.push(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

  // IHDR chunk
  const ihdr = createIHDRChunk(width, height, bitDepth, colorType);
  chunks.push(ihdr);

  // PLTE chunk (required for palette color type)
  if (colorType === PNG_COLOR_PALETTE) {
    const plte = createPLTEChunk();
    chunks.push(plte);
  }

  // pHYs chunk (pixels per unit, unit 1 = meter)
  if (phys) {
    const data = new DataView(new ArrayBuffer(9));
    data.setUint32(0, phys.x);
    data.setUint32(4, phys.y);
    data.setUint8(8, phys.unit);
    chunks.push(createChunk('pHYs', new Uint8Array(data.buffer)));
  }

  // IDAT chunk (compressed pixel data)
  const idat = createIDATChunk(width, height, colorType, bitDepth, alpha);
  chunks.push(idat);

  // IEND chunk
  chunks.push(createIENDChunk());

  return concatenateChunks(chunks);
}

function createIHDRChunk(width: number, height: number, bitDepth: number, colorType: number): Uint8Array {
  const data = new Uint8Array(13);
  // Width (4 bytes, big-endian)
  data[0] = (width >> 24) & 0xff;
  data[1] = (width >> 16) & 0xff;
  data[2] = (width >> 8) & 0xff;
  data[3] = width & 0xff;
  // Height (4 bytes, big-endian)
  data[4] = (height >> 24) & 0xff;
  data[5] = (height >> 16) & 0xff;
  data[6] = (height >> 8) & 0xff;
  data[7] = height & 0xff;
  // Bit depth
  data[8] = bitDepth;
  // Color type
  data[9] = colorType;
  // Compression method (0 = deflate)
  data[10] = 0;
  // Filter method (0 = adaptive)
  data[11] = 0;
  // Interlace method (0 = none)
  data[12] = 0;

  return createChunk('IHDR', data);
}

function createPLTEChunk(): Uint8Array {
  // Create a simple 256-color palette (grayscale ramp)
  const data = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    data[i * 3] = i; // R
    data[i * 3 + 1] = i; // G
    data[i * 3 + 2] = i; // B
  }
  return createChunk('PLTE', data);
}

function createIDATChunk(width: number, height: number, colorType: number, bitDepth: number, alpha = 255): Uint8Array {
  // Calculate bytes per pixel based on color type
  const bytesPerComponent = bitDepth / 8;
  let bytesPerPixel: number;

  switch (colorType) {
    case PNG_COLOR_GRAYSCALE:
      bytesPerPixel = bytesPerComponent;
      break;
    case PNG_COLOR_RGB:
      bytesPerPixel = 3 * bytesPerComponent;
      break;
    case PNG_COLOR_PALETTE:
      bytesPerPixel = 1; // Index into palette
      break;
    case PNG_COLOR_GRAYSCALE_ALPHA:
      bytesPerPixel = 2 * bytesPerComponent;
      break;
    case PNG_COLOR_RGBA:
      bytesPerPixel = 4 * bytesPerComponent;
      break;
    default:
      throw new Error(`Unknown color type: ${colorType}`);
  }

  // Create raw pixel data with filter bytes
  const scanlineBytes = width * bytesPerPixel;
  const rawData = new Uint8Array(height * (scanlineBytes + 1));

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (scanlineBytes + 1);
    // Filter type 0 (None) for simplicity
    rawData[rowOffset] = 0;

    for (let x = 0; x < width; x++) {
      const pixelOffset = rowOffset + 1 + x * bytesPerPixel;
      // Create a simple gradient pattern
      const value = Math.floor(((x + y) * 255) / (width + height - 2)) || 0;

      switch (colorType) {
        case PNG_COLOR_GRAYSCALE:
          if (bitDepth === 16) {
            rawData[pixelOffset] = value;
            rawData[pixelOffset + 1] = value;
          } else {
            rawData[pixelOffset] = value;
          }
          break;
        case PNG_COLOR_RGB:
          if (bitDepth === 16) {
            rawData[pixelOffset] = value;
            rawData[pixelOffset + 1] = value;
            rawData[pixelOffset + 2] = value;
            rawData[pixelOffset + 3] = value;
            rawData[pixelOffset + 4] = value;
            rawData[pixelOffset + 5] = value;
          } else {
            rawData[pixelOffset] = value; // R
            rawData[pixelOffset + 1] = value; // G
            rawData[pixelOffset + 2] = value; // B
          }
          break;
        case PNG_COLOR_PALETTE:
          rawData[pixelOffset] = value; // Palette index
          break;
        case PNG_COLOR_GRAYSCALE_ALPHA:
          if (bitDepth === 16) {
            rawData[pixelOffset] = value;
            rawData[pixelOffset + 1] = value;
            rawData[pixelOffset + 2] = alpha; // Alpha
            rawData[pixelOffset + 3] = alpha;
          } else {
            rawData[pixelOffset] = value;
            rawData[pixelOffset + 1] = alpha; // Alpha
          }
          break;
        case PNG_COLOR_RGBA:
          if (bitDepth === 16) {
            rawData[pixelOffset] = value;
            rawData[pixelOffset + 1] = value;
            rawData[pixelOffset + 2] = value;
            rawData[pixelOffset + 3] = value;
            rawData[pixelOffset + 4] = value;
            rawData[pixelOffset + 5] = value;
            rawData[pixelOffset + 6] = alpha; // Alpha
            rawData[pixelOffset + 7] = alpha;
          } else {
            rawData[pixelOffset] = value; // R
            rawData[pixelOffset + 1] = value; // G
            rawData[pixelOffset + 2] = value; // B
            rawData[pixelOffset + 3] = alpha; // Alpha
          }
          break;
      }
    }
  }

  // Compress with zlib (deflate)
  const compressed = deflate(rawData);

  return createChunk('IDAT', compressed);
}

function createIENDChunk(): Uint8Array {
  return createChunk('IEND', new Uint8Array(0));
}

function createChunk(type: string, data: Uint8Array): Uint8Array {
  const length = data.length;
  const chunk = new Uint8Array(12 + length);

  // Length (4 bytes, big-endian)
  chunk[0] = (length >> 24) & 0xff;
  chunk[1] = (length >> 16) & 0xff;
  chunk[2] = (length >> 8) & 0xff;
  chunk[3] = length & 0xff;

  // Type (4 bytes)
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }

  // Data
  chunk.set(data, 8);

  // CRC (4 bytes) - calculate CRC32 of type + data
  const crc = crc32(chunk.subarray(4, 8 + length));
  chunk[8 + length] = (crc >> 24) & 0xff;
  chunk[8 + length + 1] = (crc >> 16) & 0xff;
  chunk[8 + length + 2] = (crc >> 8) & 0xff;
  chunk[8 + length + 3] = crc & 0xff;

  return chunk;
}

function concatenateChunks(chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

// CRC32 lookup table
const crcTable: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
